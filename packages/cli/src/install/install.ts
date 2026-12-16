import {
	access,
	mkdir,
	readFile,
	realpath,
	rename,
	rm,
	stat,
	unlink,
	writeFile,
} from "node:fs/promises";
import {
	dirname,
	isAbsolute,
	join,
	posix,
	relative,
	resolve,
	sep,
	win32,
} from "node:path";
import postcss from "postcss";
import ts from "typescript";
import { fingerprint } from "../fingerprint";
import type { AgentId, Lock } from "../lock";
import { readLock, writeLock } from "../lock";
import {
	createRegistryClient,
	type RegistryItemJson,
} from "../registry/client";
import { semverPattern } from "../semver";
import { ThemeManifestSchema } from "../theme/manifest";
import {
	ensureClaudeImport,
	hasClaudeImport,
	managedBlockContent,
	renderManagedBlock,
	upsertManagedBlock,
} from "./agents-md";
import { safeProjectPath } from "./safe-project-path";

type ConflictChoice = "overwrite" | "abort";
type InstallOptions = {
	cwd: string;
	theme: string;
	registry: string;
	agents: AgentId[];
	hookCommand: string;
	resolveConflict?: (file: string) => ConflictChoice | Promise<ConflictChoice>;
	installPackages?: (packages: string[]) => void | Promise<void>;
	resolve?: (file: string, diff: string) => Promise<"keep" | "take">;
	writeFileAtomically?: (path: string, content: string) => Promise<void>;
};

type PendingFile = {
	path: string;
	target: string;
	content: string;
	hash: string;
};

export async function installTheme(options: InstallOptions): Promise<Lock> {
	const cwd = await realpath(resolve(options.cwd));
	const existingLock = await readLock(cwd);
	const client = createRegistryClient(options.registry);
	const registryVersion = await client.registryVersion();
	const root = await client.getItem(`theme/${options.theme}`);
	const collected = await collectItems(root, client.getItem);
	const targets = await resolveTargets(cwd);
	const pending = new Map<string, PendingFile>();
	const skippedUtils = new Set<string>();
	const mergedStylesheets = new Set<string>();
	for (const item of collected) {
		for (const file of item.files) {
			const path = await resolveTarget(cwd, file.target, targets);
			if (path.endsWith("/lib/utils.ts") && (await hasCompatibleCn(path))) {
				skippedUtils.add(relative(cwd, path).replaceAll("\\", "/"));
				continue;
			}
			const relativePath = relative(cwd, path).replaceAll("\\", "/");
			pending.set(relativePath, {
				path,
				target: file.target,
				content: file.content,
				hash: fingerprint(file.content),
			});
		}
	}
	const manifestFile = pending.get(".agents/forge614-design/theme.json");
	if (!manifestFile) throw new Error("Registry theme manifest is missing.");
	const manifest = ThemeManifestSchema.parse(JSON.parse(manifestFile.content));
	const tokenFile = [...pending.values()].find((file) =>
		file.target.endsWith("/tokens.css"),
	);
	const stylesheet = await updateGlobalStylesheet(cwd, tokenFile, targets);
	const initChanges = existingLock?.initChanges ?? {
		agentsMdCreated: false,
		agentsMdSeparatorAdded: false,
		claudeImportAdded: false,
		claudeImportSeparatorAdded: false,
		packages: [],
		stylesheetImports: {},
	};
	if (stylesheet) {
		const styleRelative = relative(cwd, stylesheet.path).replaceAll("\\", "/");
		let styleContent = stylesheet.content;
		const previousImport = initChanges.stylesheetImports[styleRelative];
		if (
			existingLock?.theme !== manifest.name &&
			existingLock?.initChanges &&
			previousImport
		) {
			styleContent = removeCssImport(styleContent, previousImport.importPath);
			delete initChanges.stylesheetImports[styleRelative];
		}
		try {
			const original = await readFile(
				await safeProjectPath(
					cwd,
					relative(cwd, stylesheet.path).replaceAll("\\", "/"),
				),
				"utf8",
			);
			const importPath = stylesheetImportPath(styleContent, original);
			if (importPath)
				initChanges.stylesheetImports[styleRelative] = {
					importPath,
					separatorAdded:
						previousImport?.separatorAdded ??
						!(original.endsWith("\n") || original.endsWith("\r")),
				};
		} catch {}
		const relativePath = relative(cwd, stylesheet.path).replaceAll("\\", "/");
		pending.set(relativePath, {
			path: stylesheet.path,
			target: relativePath,
			content: styleContent,
			hash: fingerprint(styleContent),
		});
		mergedStylesheets.add(relativePath);
	}
	const agentsPath = await safeProjectPath(cwd, "AGENTS.md");
	let agentsText: string | null = null;
	try {
		agentsText = await readFile(agentsPath, "utf8");
	} catch (error) {
		if (!isMissing(error)) throw error;
	}
	if (!existingLock?.initChanges)
		initChanges.agentsMdCreated = agentsText === null;
	if (agentsText !== null && !existingLock?.initChanges)
		initChanges.agentsMdSeparatorAdded =
			agentsText.length > 0 &&
			!agentsText.endsWith("\n") &&
			!agentsText.endsWith("\r");
	if (agentsText !== null && existingLock?.initChanges?.managedBlockHash) {
		const currentBlock = managedBlockContent(agentsText);
		if (
			currentBlock &&
			fingerprint(currentBlock) !== existingLock.initChanges.managedBlockHash
		)
			console.warn(
				"The managed AGENTS.md block has edits that will be replaced.",
			);
	}
	const managedAgents = upsertManagedBlock(
		agentsText,
		renderManagedBlock(manifest.name, manifest.version),
	);
	const managedContent = managedBlockContent(managedAgents);
	if (!managedContent) throw new Error("Managed AGENTS.md block is missing.");
	initChanges.managedBlockHash = fingerprint(managedContent);
	pending.set("AGENTS.md", {
		path: agentsPath,
		target: "~/AGENTS.md",
		content: managedAgents,
		hash: fingerprint(managedAgents),
	});
	const claudePath = await safeProjectPath(cwd, "CLAUDE.md");
	try {
		const claudeText = await readFile(claudePath, "utf8");
		if (!existingLock?.initChanges) {
			const hadImport = hasClaudeImport(claudeText);
			initChanges.claudeImportAdded =
				!hadImport && ensureClaudeImport(claudeText) !== claudeText;
			initChanges.claudeImportSeparatorAdded =
				initChanges.claudeImportAdded &&
				claudeText.length > 0 &&
				!claudeText.endsWith("\n") &&
				!claudeText.endsWith("\r");
		}
		const updated = ensureClaudeImport(claudeText);
		if (updated !== claudeText)
			pending.set("CLAUDE.md", {
				path: claudePath,
				target: "~/CLAUDE.md",
				content: updated,
				hash: fingerprint(updated),
			});
	} catch (error) {
		if (!isMissing(error)) throw error;
	}

	const conflicts: PendingFile[] = [];
	const adopted = new Set<string>();
	const keepCustomized = new Set<string>();
	const switchRemovals = new Set<string>();
	if (existingLock && existingLock.theme !== manifest.name) {
		for (const [oldPath, expected] of Object.entries(existingLock.files)) {
			const oldComponent = componentPath(oldPath, existingLock.theme);
			if (!oldComponent) continue;
			const newPath = [...pending.keys()].find((path) => {
				const nextComponent = componentPath(path, manifest.name);
				return nextComponent?.slug === oldComponent.slug;
			});
			if (!newPath) continue;
			const current = await readFile(
				await safeProjectPath(cwd, oldPath),
				"utf8",
			).catch((error) => {
				if (isMissing(error)) return null;
				throw error;
			});
			if (current === null) continue;
			if (fingerprint(current) !== expected) {
				const choice = options.resolve
					? await options.resolve(
							oldPath,
							createDiff(pending.get(newPath)?.content ?? "", current),
						)
					: "keep";
				if (choice === "keep") continue;
			}
			switchRemovals.add(oldPath);
		}
	}
	for (const file of pending.values()) {
		try {
			const relativePath = relative(cwd, file.path).replaceAll("\\", "/");
			if (mergedStylesheets.has(relative(cwd, file.path).replaceAll("\\", "/")))
				continue;
			const existing = await readFile(
				await safeProjectPath(cwd, relativePath),
				"utf8",
			);
			if (relativePath === "AGENTS.md" || relativePath === "CLAUDE.md")
				continue;
			if (fingerprint(existing) === file.hash)
				adopted.add(relative(cwd, file.path).replaceAll("\\", "/"));
			else if (
				existingLock?.files[relativePath] &&
				relativePath.startsWith(".agents/forge614-design/")
			) {
				adopted.delete(relativePath);
			} else if (existingLock?.files[relativePath] && options.resolve) {
				const priorHash = existingLock.files[relativePath];
				if (fingerprint(existing) !== priorHash) {
					const choice = await options.resolve(
						relativePath,
						createDiff(file.content, existing),
					);
					if (choice === "keep") keepCustomized.add(relativePath);
				} else adopted.delete(relativePath);
				if (!keepCustomized.has(relativePath)) adopted.delete(relativePath);
			} else conflicts.push(file);
		} catch (error) {
			if (!isMissing(error)) throw error;
		}
	}
	const resolutions: ConflictChoice[] = [];
	for (const file of conflicts) {
		const relativePath = relative(cwd, file.path).replaceAll("\\", "/");
		resolutions.push(
			options.resolveConflict
				? await options.resolveConflict(relativePath)
				: "abort",
		);
	}
	if (resolutions.includes("abort")) {
		const names = conflicts
			.map((file) => relative(cwd, file.path).replaceAll("\\", "/"))
			.join(", ");
		throw new Error(
			`Installation stopped because these files already exist: ${names}. Resolve the conflicts, then run init again.`,
		);
	}

	const dependencies = [
		...new Set(
			collected
				.filter(
					(item) =>
						!(
							skippedUtils.size &&
							item.name === `component/${manifest.name}/utils`
						),
				)
				.flatMap((item) => item.dependencies ?? []),
		),
	];
	const peers = Object.keys(manifest.peerDependencies ?? {});
	if (peers.includes("react") && !(await hasProjectDependency(cwd, "react")))
		console.warn(
			"Theme peer dependency react must be installed in your project.",
		);
	validatePackageSpecs(dependencies);
	initChanges.packages = [
		...new Set([...initChanges.packages, ...dependencies]),
	];
	if (existingLock) {
		const obsolete = Object.keys(existingLock.files).filter(
			(path) =>
				!pending.has(path) &&
				!switchRemovals.has(path) &&
				!(
					existingLock.theme !== manifest.name &&
					componentPath(path, existingLock.theme)?.slug &&
					[...pending.keys()].some(
						(next) =>
							componentPath(next, manifest.name)?.slug ===
							componentPath(path, existingLock.theme)?.slug,
					)
				),
		);
		if (obsolete.length)
			console.warn(
				`Files from the previous theme are not included and were kept: ${obsolete.join(", ")}`,
			);
	}
	const registryUrl = new URL(client.registryUrl);
	const retained: Record<string, string> = {
		...(existingLock?.retained ?? {}),
	};
	if (existingLock && existingLock.theme !== manifest.name) {
		for (const [path, hash] of Object.entries(existingLock.files)) {
			if (!pending.has(path) && !switchRemovals.has(path))
				retained[path] = hash;
		}
	}
	for (const path of pending.keys()) delete retained[path];
	const lock: Lock = {
		theme: manifest.name,
		themeVersion: manifest.version,
		registryVersion,
		registryUrl: registryUrl.href,
		agents: options.agents,
		hookCommand: options.hookCommand,
		files: Object.fromEntries(
			[...pending]
				.filter(
					([path]) =>
						!skippedUtils.has(path) &&
						!mergedStylesheets.has(path) &&
						path !== "AGENTS.md" &&
						path !== "CLAUDE.md",
				)
				.map(([path, file]) => [path, file.hash]),
		),
		...(Object.keys(retained).length ? { retained } : {}),
		initChanges,
	};
	const writes = [...pending.values()].filter((file) => {
		const relativePath = relative(cwd, file.path).replaceAll("\\", "/");
		return (
			!skippedUtils.has(relativePath) &&
			!adopted.has(relativePath) &&
			!keepCustomized.has(relativePath)
		);
	});
	initChanges.createdDirectories = [
		...new Set([
			...(initChanges.createdDirectories ?? []),
			...(await directoriesMissingBeforeWrite(
				cwd,
				writes.map((file) => file.path),
			)),
		]),
	];
	for (const file of writes) await assertWritable(file.path);
	for (const oldPath of switchRemovals) await safeProjectPath(cwd, oldPath);
	try {
		for (const file of writes)
			await (options.writeFileAtomically ?? atomicWrite)(
				file.path,
				file.content,
			);
		for (const oldPath of switchRemovals)
			await rm(await safeProjectPath(cwd, oldPath), { force: true });
		await writeLock(cwd, lock);
	} catch (error) {
		const actual: Record<string, string> = {};
		for (const path of new Set([
			...Object.keys(existingLock?.files ?? {}),
			...Object.keys(lock.files),
		])) {
			try {
				actual[path] = fingerprint(
					await readFile(await safeProjectPath(cwd, path)),
				);
			} catch (readError) {
				if (!isMissing(readError)) throw readError;
			}
		}
		const partialLock: Lock = {
			...lock,
			theme: existingLock?.theme ?? lock.theme,
			themeVersion: existingLock?.themeVersion ?? lock.themeVersion,
			registryVersion: existingLock?.registryVersion ?? lock.registryVersion,
			registryUrl: existingLock?.registryUrl ?? lock.registryUrl,
			files: actual,
		};
		await writeLock(cwd, partialLock);
		throw new Error(
			`Theme installation stopped partway through. The lock records the files that remain; fix the destination and run ${existingLock ? "update" : "init"} again. ${errorMessage(error)}`,
			{ cause: error },
		);
	}
	if (keepCustomized.size)
		console.log(
			`Preserved customized files: ${[...keepCustomized].join(", ")}`,
		);
	if (dependencies.length) {
		try {
			await options.installPackages?.(dependencies);
		} catch (error) {
			throw new Error(
				`Theme files and lock are installed. Run your package manager install command again to finish installing: ${errorMessage(error)}`,
				{ cause: error },
			);
		}
	}
	if (skippedUtils.size)
		console.log(
			"Reused existing @/lib/utils.ts because its cn export calls clsx and tailwind-merge.",
		);
	return lock;
}

function componentPath(path: string, theme: string): { slug: string } | null {
	const match = new RegExp(
		`^(?:.*\\/)?components/${escapeRegExp(theme)}/([A-Za-z0-9][A-Za-z0-9._-]*)\\.tsx$`,
	).exec(path);
	return match?.[1] ? { slug: match[1] } : null;
}

function createDiff(upstream: string, current: string): string {
	const oldLines = current.split(/\r?\n/);
	const newLines = upstream.split(/\r?\n/);
	return `--- installed\n+++ theme\n-${oldLines.join("\n-")}\n+${newLines.join("\n+")}`;
}

function stylesheetImportPath(
	updated: string,
	original: string,
): string | null {
	const imports = (source: string) =>
		[...source.matchAll(/@import\s+["']([^"']+)["'];/g)].map(
			(match) => match[1],
		);
	const previous = new Set(imports(original));
	return imports(updated).find((path) => path && !previous.has(path)) ?? null;
}

function removeCssImport(content: string, importPath: string): string {
	const line = new RegExp(
		`^([\\t ]*@import\\s+["']${escapeRegExp(importPath)}["'];)(?:\\r?\\n)?`,
		"m",
	);
	return content.replace(line, "");
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function installRegistryItem(options: {
	cwd: string;
	itemName: string;
	registry: string;
	resolveConflict?: (file: string) => ConflictChoice | Promise<ConflictChoice>;
	installPackages?: (packages: string[]) => void | Promise<void>;
}): Promise<string[]> {
	const cwd = await realpath(resolve(options.cwd));
	const lock = await readLock(cwd);
	if (!lock) throw new Error("No theme is installed. Run init first.");
	const client = createRegistryClient(
		pinRegistrySource(options.registry, lock.registryVersion),
	);
	const item = await client.getItem(options.itemName);
	const items = await collectItems(item, client.getItem);
	const targets = await resolveTargets(cwd);
	const files = new Map<string, PendingFile>();
	let skippedUtils = false;
	for (const registryItem of items)
		for (const file of registryItem.files) {
			const path = await resolveTarget(cwd, file.target, targets);
			const relativePath = relative(cwd, path).replaceAll("\\", "/");
			if (
				relativePath.endsWith("/lib/utils.ts") &&
				(await hasCompatibleCn(path))
			) {
				skippedUtils = true;
				continue;
			}
			files.set(relativePath, {
				path,
				target: file.target,
				content: file.content,
				hash: fingerprint(file.content),
			});
		}
	const deps = [
		...new Set(
			items
				.filter((entry) => !(skippedUtils && entry.name.endsWith("/utils")))
				.flatMap((entry) => entry.dependencies ?? []),
		),
	];
	validatePackageSpecs(deps);
	await applyFiles(cwd, files, lock, options.resolveConflict);
	if (deps.length) {
		try {
			await options.installPackages?.(deps);
		} catch (error) {
			throw new Error(
				`Component files and lock are installed. Run your package manager install command again to finish installing: ${errorMessage(error)}`,
				{ cause: error },
			);
		}
	}
	return [...files.keys()];
}

export async function applyFiles(
	cwd: string,
	pending: Map<string, PendingFile>,
	lock: Lock,
	resolveConflict?: (file: string) => ConflictChoice | Promise<ConflictChoice>,
): Promise<void> {
	const conflicts: PendingFile[] = [];
	const adopted = new Set<string>();
	for (const [relativePath, file] of pending) {
		try {
			const existing = await readFile(
				await safeProjectPath(cwd, relativePath),
				"utf8",
			);
			if (fingerprint(existing) === file.hash) adopted.add(relativePath);
			else conflicts.push(file);
		} catch (error) {
			if (!isMissing(error)) throw error;
		}
	}
	const choices: ConflictChoice[] = [];
	for (const file of conflicts) {
		const relativePath = relative(cwd, file.path).replaceAll("\\", "/");
		choices.push(
			resolveConflict ? await resolveConflict(relativePath) : "abort",
		);
	}
	if (choices.includes("abort"))
		throw new Error(
			`Installation stopped because these files already exist: ${conflicts.map((file) => relative(cwd, file.path).replaceAll("\\", "/")).join(", ")}.`,
		);
	for (const [relativePath, file] of pending) {
		if (!adopted.has(relativePath)) {
			await mkdir(dirname(file.path), { recursive: true });
			await writeFile(
				await safeProjectPath(cwd, relativePath),
				file.content,
				"utf8",
			);
		}
		lock.files[relativePath] = file.hash;
	}
	lock.initChanges ??= {
		agentsMdCreated: false,
		agentsMdSeparatorAdded: false,
		claudeImportAdded: false,
		claudeImportSeparatorAdded: false,
		packages: [],
		stylesheetImports: {},
	};
	lock.initChanges.createdDirectories = [
		...new Set([
			...(lock.initChanges.createdDirectories ?? []),
			...(await directoriesMissingBeforeWrite(
				cwd,
				[...pending.values()].map((file) => file.path),
			)),
		]),
	];
	await writeLock(cwd, lock);
}

async function directoriesMissingBeforeWrite(
	cwd: string,
	files: string[],
): Promise<string[]> {
	const missing = new Set<string>();
	for (const file of files) {
		let directory = dirname(file);
		while (directory !== cwd && directory.startsWith(`${cwd}/`)) {
			try {
				await access(directory);
				break;
			} catch (error) {
				if (!isMissing(error)) throw error;
				missing.add(relative(cwd, directory).replaceAll("\\", "/"));
				directory = dirname(directory);
			}
		}
	}
	return [...missing];
}

async function collectItems(
	root: RegistryItemJson,
	getItem: (name: string) => Promise<RegistryItemJson>,
): Promise<RegistryItemJson[]> {
	const result: RegistryItemJson[] = [];
	const visited = new Set<string>();
	const visit = async (item: RegistryItemJson) => {
		if (visited.has(item.name)) return;
		visited.add(item.name);
		result.push(item);
		for (const dependency of item.registryDependencies ?? []) {
			if (!dependency.startsWith("@forge614-design/"))
				throw new Error(`Unsupported registry dependency "${dependency}".`);
			await visit(await getItem(dependency));
		}
	};
	await visit(root);
	return result;
}

type TargetResolver = {
	aliasRoot: string | null;
	aliases: Record<string, string>;
	cssFile: string | null;
};

async function resolveTargets(cwd: string): Promise<TargetResolver> {
	let aliasRoot: string | null = null;
	let aliases: Record<string, string> = {};
	let cssFile: string | null = null;
	let hasComponentsConfig = false;
	try {
		const components = JSON.parse(
			await readFile(await safeProjectPath(cwd, "components.json"), "utf8"),
		) as { aliases?: Record<string, unknown>; tailwind?: { css?: unknown } };
		hasComponentsConfig = true;
		aliases = Object.fromEntries(
			Object.entries(components.aliases ?? {}).filter(
				(entry): entry is [string, string] => typeof entry[1] === "string",
			),
		);
		if (typeof components.tailwind?.css === "string")
			cssFile = components.tailwind.css;
		aliasRoot = await aliasRootFromTsconfig(cwd);
		if (!aliasRoot) aliasRoot = inferAliasRoot(aliases);
	} catch (error) {
		if (!isMissing(error))
			throw new Error(`Unable to read components.json: ${errorMessage(error)}`);
	}
	if (!hasComponentsConfig) aliasRoot = await aliasRootFromTsconfig(cwd);
	return { aliasRoot, aliases, cssFile };
}

async function resolveTarget(
	cwd: string,
	target: string,
	resolver: TargetResolver,
): Promise<string> {
	let relativePath: string;
	if (target.startsWith("~/")) relativePath = target.slice(2);
	else if (target.startsWith("@/")) {
		if (!resolver.aliasRoot)
			throw new Error(
				"Cannot resolve registry target '@/'. Add an '@/*' path alias to tsconfig.json or aliases to components.json.",
			);
		relativePath = join(resolver.aliasRoot, target.slice(2));
	} else
		throw new Error(
			`Unsupported registry target "${target}"; expected "~/" or "@/".`,
		);
	if (
		isAbsolute(relativePath) ||
		win32.isAbsolute(relativePath) ||
		relativePath.split(/[\\/]/).includes("..")
	)
		throw new Error(
			`Registry target "${target}" resolves outside the project.`,
		);
	const absolute = resolve(cwd, relativePath);
	const rel = relative(cwd, absolute);
	if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel))
		throw new Error(
			`Registry target "${target}" resolves outside the project.`,
		);
	return safeProjectPath(cwd, relativePath.replaceAll("\\", "/"));
}

async function aliasRootFromTsconfig(cwd: string): Promise<string | null> {
	const configPath = join(cwd, "tsconfig.json");
	try {
		await readFile(await safeProjectPath(cwd, "tsconfig.json"), "utf8");
	} catch (error) {
		if (isMissing(error)) return null;
		throw error;
	}
	const config = ts.getParsedCommandLineOfConfigFile(
		configPath,
		{},
		{
			...ts.sys,
			onUnRecoverableConfigFileDiagnostic(diagnostic) {
				throw new Error(
					ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
				);
			},
		},
	);
	const paths = config?.options.paths as Record<string, string[]> | undefined;
	const target = paths?.["@/*"]?.[0];
	if (!target) return null;
	const pathsBasePath =
		typeof config?.options.pathsBasePath === "string"
			? config.options.pathsBasePath
			: cwd;
	return relative(cwd, resolve(pathsBasePath, target.replace(/\*.*$/, "")));
}

function inferAliasRoot(aliases: Record<string, string>): string | null {
	for (const key of ["components", "ui", "utils"]) {
		const value = aliases[key];
		if (!value?.startsWith("@/")) continue;
		const suffix =
			key === "components"
				? /components\/?$/
				: key === "ui"
					? /components\/ui\/?$/
					: /lib\/utils\/?$/;
		if (suffix.test(value.slice(2)))
			return value.slice(2).replace(suffix, "") || ".";
	}
	return null;
}

async function updateGlobalStylesheet(
	cwd: string,
	tokenFile: PendingFile | undefined,
	targets: TargetResolver,
): Promise<{ path: string; content: string } | null> {
	if (!tokenFile) return null;
	if (!targets.cssFile) {
		console.warn(
			`Could not locate the global stylesheet. Add this import: @import "${tokenFile.target}";`,
		);
		return null;
	}
	const cssPath = await resolveStylesheetTarget(cwd, targets.cssFile);
	const tokenPath = relative(dirname(cssPath), tokenFile.path).replaceAll(
		"\\",
		"/",
	);
	const importPath = `./${tokenPath.replace(/^\.\//, "")}`;
	try {
		const content = await readFile(
			await safeProjectPath(cwd, relative(cwd, cssPath).replaceAll("\\", "/")),
			"utf8",
		);
		const updated = insertTokensImport(content, importPath);
		return { path: cssPath, content: updated };
	} catch (error) {
		if (isMissing(error)) {
			console.warn(
				`Could not locate the global stylesheet "${targets.cssFile}". Add this import: @import "${importPath}";`,
			);
			return null;
		}
		if (error instanceof postcss.CssSyntaxError) {
			console.warn(
				`Could not parse global stylesheet "${relative(cwd, cssPath).replaceAll("\\", "/")}". Add this import: @import "${importPath}";`,
			);
			return null;
		}
		throw error;
	}
}

async function resolveStylesheetTarget(
	cwd: string,
	target: string,
): Promise<string> {
	if (
		isAbsolute(target) ||
		win32.isAbsolute(target) ||
		target.split(/[\\/]/).includes("..")
	)
		throw new Error(
			`Registry target "<global stylesheet>" resolves outside the project.`,
		);
	const absolute = resolve(cwd, target);
	const rel = relative(cwd, absolute);
	if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel))
		throw new Error(
			`Registry target "<global stylesheet>" resolves outside the project.`,
		);
	return safeProjectPath(cwd, target.replaceAll("\\", "/"));
}

async function assertWritable(path: string): Promise<void> {
	try {
		const info = await stat(path);
		if ((info.mode & 0o222) === 0)
			throw new Error(`Destination is read-only: ${path}`);
		await access(path, 2);
	} catch (error) {
		if (isMissing(error)) {
			const parent = dirname(path);
			try {
				const info = await stat(parent);
				if ((info.mode & 0o222) === 0)
					throw new Error(`Destination directory is read-only: ${parent}`);
				await access(parent, 2);
			} catch (parentError) {
				if (!isMissing(parentError)) throw parentError;
				await assertWritable(dirname(parent));
			}
		} else throw error;
	}
}

async function atomicWrite(path: string, content: string): Promise<void> {
	await mkdir(dirname(path), { recursive: true });
	const temporary = join(
		dirname(path),
		`.forge614-${process.pid}-${Math.random().toString(16).slice(2)}.tmp`,
	);
	try {
		await writeFile(temporary, content, "utf8");
		await rename(temporary, path);
	} catch (error) {
		await unlink(temporary).catch(() => {});
		throw error;
	}
}

export function insertTokensImport(
	content: string,
	importPath: string,
): string {
	const eol = content.includes("\r\n") ? "\r\n" : "\n";
	const importLine = `@import "${importPath}";`;
	const root = postcss.parse(content);
	const nodes = root.nodes ?? [];
	const normalizedImportPath = normalizeCssImportPath(importPath);
	const hasTokensImport = nodes.some((node) => {
		if (node.type !== "atrule" || node.name.toLowerCase() !== "import")
			return false;
		const importedPath = parseCssImportPath(node.params);
		return (
			importedPath !== null &&
			normalizeCssImportPath(importedPath) === normalizedImportPath
		);
	});
	if (hasTokensImport) return content;

	let tailwindImport: postcss.AtRule | undefined;
	let lastInitialImport: postcss.AtRule | undefined;
	let lastPreludeRule: postcss.AtRule | undefined;
	for (const node of nodes) {
		if (node.type === "comment") continue;
		if (node.type !== "atrule") break;
		const name = node.name.toLowerCase();
		if (name === "charset" || name === "layer") lastPreludeRule = node;
		if (name !== "import") {
			if (name !== "charset" && name !== "layer") break;
			continue;
		}
		lastInitialImport = node;
		if (isTailwindImport(node)) tailwindImport = node;
	}
	const insertionNode = tailwindImport ?? lastInitialImport ?? lastPreludeRule;
	let index = insertionNode?.source?.end?.offset ?? 0;
	if (index > 0) {
		const lineEnd = content.indexOf("\n", index);
		const trailingLine = content.slice(
			index,
			lineEnd >= 0 ? lineEnd : content.length,
		);
		if (/^(?:\s|\/\*.*?\*\/)*$/.test(trailingLine)) {
			if (lineEnd >= 0) index = lineEnd + 1;
		}
	}
	const prefix = content.slice(0, index);
	const suffix = content.slice(index);
	const before = prefix && !prefix.endsWith("\n") ? `${prefix}${eol}` : prefix;
	return `${before}${importLine}${eol}${suffix}`;
}

function parseCssImportPath(params: string): string | null {
	const quoted = /^(?:url\(\s*)?(["'])(.*?)\1\s*\)?(?:\s|$)/i.exec(
		params.trim(),
	);
	return quoted?.[2] ?? null;
}

function normalizeCssImportPath(path: string): string {
	return posix.normalize(path.replaceAll("\\", "/"));
}

function isTailwindImport(node: postcss.AtRule): boolean {
	return /^(["'])tailwindcss(?:\/[^"']*)?\1(?:\s+source\([^)]*\))?$/.test(
		node.params.trim(),
	);
}

export function isCompatibleCn(source: string): boolean {
	const parsed = ts.createSourceFile(
		"utils.ts",
		source,
		ts.ScriptTarget.Latest,
		true,
		ts.ScriptKind.TS,
	);
	if (
		parsed.statements.some(
			(statement) =>
				ts.isExportAssignment(statement) && !statement.isExportEquals,
		)
	)
		return false;
	let clsxImported = false;
	let twMergeImported = false;
	for (const statement of parsed.statements) {
		if (
			!ts.isImportDeclaration(statement) ||
			!ts.isStringLiteral(statement.moduleSpecifier)
		)
			continue;
		const moduleName = statement.moduleSpecifier.text;
		if (
			moduleName === "clsx" &&
			!statement.importClause?.isTypeOnly &&
			statement.importClause?.namedBindings &&
			ts.isNamedImports(statement.importClause.namedBindings) &&
			statement.importClause.namedBindings.elements.some(
				(item) =>
					!item.isTypeOnly &&
					item.name.text === "clsx" &&
					(!item.propertyName || item.propertyName.text === "clsx"),
			)
		)
			clsxImported = true;
		if (
			moduleName === "tailwind-merge" &&
			!statement.importClause?.isTypeOnly &&
			statement.importClause?.namedBindings &&
			ts.isNamedImports(statement.importClause.namedBindings) &&
			statement.importClause.namedBindings.elements.some(
				(item) =>
					!item.isTypeOnly &&
					item.name.text === "twMerge" &&
					(!item.propertyName || item.propertyName.text === "twMerge"),
			)
		)
			twMergeImported = true;
	}
	if (!clsxImported || !twMergeImported) return false;
	for (const statement of parsed.statements) {
		if (
			ts.isFunctionDeclaration(statement) &&
			statement.name?.text === "cn" &&
			hasExport(statement) &&
			!hasDefaultExport(statement) &&
			isSynchronousFunction(statement.modifiers, statement.asteriskToken) &&
			statement.body &&
			isExactCnFunction(statement.parameters, statement.body)
		)
			return true;
		if (ts.isVariableStatement(statement)) {
			for (const declaration of statement.declarationList.declarations) {
				if (
					!ts.isIdentifier(declaration.name) ||
					declaration.name.text !== "cn" ||
					!declaration.initializer
				)
					continue;
				const exported =
					(hasExport(statement) && !hasDefaultExport(statement)) ||
					parsed.statements.some(
						(entry) =>
							ts.isExportDeclaration(entry) &&
							!entry.isTypeOnly &&
							entry.exportClause &&
							ts.isNamedExports(entry.exportClause) &&
							entry.exportClause.elements.some(
								(item) => !item.isTypeOnly && item.name.text === "cn",
							),
					);
				const initializer = declaration.initializer;
				if (
					!exported ||
					!(
						ts.isArrowFunction(initializer) ||
						ts.isFunctionExpression(initializer)
					) ||
					!isSynchronousFunction(
						initializer.modifiers,
						ts.isFunctionExpression(initializer)
							? initializer.asteriskToken
							: undefined,
					) ||
					!isExactCnFunction(initializer.parameters, initializer.body)
				)
					continue;
				return true;
			}
		}
	}
	return false;
}

function isSynchronousFunction(
	modifiers: ts.NodeArray<ts.ModifierLike> | undefined,
	asteriskToken: ts.AsteriskToken | undefined,
): boolean {
	return (
		!asteriskToken &&
		!modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword)
	);
}

function hasExport(statement: ts.Statement): boolean {
	return (
		ts.canHaveModifiers(statement) &&
		Boolean(
			ts
				.getModifiers(statement)
				?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword),
		)
	);
}

function hasDefaultExport(statement: ts.Statement): boolean {
	return (
		ts.canHaveModifiers(statement) &&
		Boolean(
			ts
				.getModifiers(statement)
				?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword),
		)
	);
}

function isExactCnFunction(
	parameters: readonly ts.ParameterDeclaration[],
	body: ts.ConciseBody,
): boolean {
	const parameter = parameters[0];
	if (
		parameters.length !== 1 ||
		!parameter?.dotDotDotToken ||
		!ts.isIdentifier(parameter.name)
	)
		return false;
	let outer: ts.Expression | undefined;
	if (ts.isBlock(body)) {
		const statements = body.statements;
		const statement = statements[0];
		if (
			statements.length !== 1 ||
			!statement ||
			!ts.isReturnStatement(statement)
		)
			return false;
		outer = statement.expression;
	} else outer = body;
	if (!outer) return false;
	if (
		!ts.isCallExpression(outer) ||
		!ts.isIdentifier(outer.expression) ||
		outer.expression.text !== "twMerge" ||
		outer.arguments.length !== 1
	)
		return false;
	const inner = outer.arguments[0];
	if (
		!inner ||
		!ts.isCallExpression(inner) ||
		!ts.isIdentifier(inner.expression) ||
		inner.expression.text !== "clsx" ||
		inner.arguments.length !== 1
	)
		return false;
	const argument = inner.arguments[0];
	return Boolean(
		argument &&
			ts.isIdentifier(argument) &&
			argument.text === parameter.name.text,
	);
}

function hasCompatibleCnFromPath(source: string): boolean {
	return isCompatibleCn(source);
}

async function hasCompatibleCn(path: string): Promise<boolean> {
	try {
		const source = await readFile(path, "utf8");
		return hasCompatibleCnFromPath(source);
	} catch (error) {
		if (isMissing(error)) return false;
		throw error;
	}
}

export function validatePackageSpecs(packages: string[]): void {
	const name =
		"(?:@(?:[a-z0-9][a-z0-9._-]*)/[a-z0-9][a-z0-9._-]*|[a-z0-9][a-z0-9._-]*)";
	const exactVersion = semverPattern.source.slice(1, -1);
	const pattern = new RegExp(`^${name}(?:@${exactVersion})?$`);
	for (const value of packages)
		if (!pattern.test(value))
			throw new Error(
				`Invalid npm package spec "${value}". Use a package name with an optional exact version.`,
			);
}

function pinRegistrySource(source: string, version: string): string {
	if (/^(?:https?:|file:)/.test(source)) {
		const url = new URL(source);
		const normalizedPath = url.pathname.replace(/\/+$/, "");
		const lastSegment = normalizedPath.split("/").at(-1) ?? "";
		url.pathname = semverPattern.test(lastSegment)
			? `${normalizedPath.slice(0, -lastSegment.length)}${version}`
			: `${normalizedPath}/${version}`;
		return url.href;
	}
	const normalizedPath = source.replace(/[\\/]+$/, "");
	const lastSegment = normalizedPath.split(/[\\/]/).at(-1) ?? "";
	return semverPattern.test(lastSegment)
		? `${normalizedPath.slice(0, -lastSegment.length)}${version}`
		: join(normalizedPath, version);
}

async function hasProjectDependency(
	cwd: string,
	name: string,
): Promise<boolean> {
	try {
		const packageJson = JSON.parse(
			await readFile(await safeProjectPath(cwd, "package.json"), "utf8"),
		) as {
			dependencies?: Record<string, string>;
			devDependencies?: Record<string, string>;
		};
		return (
			Object.hasOwn(packageJson.dependencies ?? {}, name) ||
			Object.hasOwn(packageJson.devDependencies ?? {}, name)
		);
	} catch (error) {
		if (isMissing(error)) return false;
		throw new Error(
			`Unable to read project package.json: ${errorMessage(error)}`,
		);
	}
}

function isMissing(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		error.code === "ENOENT"
	);
}
function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
