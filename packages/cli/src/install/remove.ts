import {
	readdir,
	readFile,
	realpath,
	rm,
	rmdir,
	writeFile,
} from "node:fs/promises";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { fingerprint } from "../fingerprint";
import { adapters } from "../hooks/adapters";
import { readLock } from "../lock";
import {
	mcpConfigFingerprint,
	removeCodexMcpToml,
	removeMcpJson,
} from "../mcp/project-config";
import {
	hasClaudeImport,
	managedBlockContent,
	removeClaudeImport,
	removeManagedBlock,
} from "./agents-md";
import { safeProjectPath } from "./safe-project-path";

export async function removeTheme(
	cwd: string,
	options: {
		resolve?: (file: string, diff: string) => Promise<boolean>;
		yes?: boolean;
	} = {},
): Promise<void> {
	const lock = await readLock(cwd);
	if (!lock) throw new Error("No theme is installed.");
	const warnings: string[] = [];
	const preserved: string[] = [];
	const fileHashes = { ...lock.files, ...lock.retained };
	const deletions: string[] = [];
	for (const [path, expected] of Object.entries(fileHashes)) {
		try {
			const absolute = await safeProjectPath(cwd, path);
			const current = await readFile(absolute);
			if (fingerprint(current) !== expected) {
				const take =
					options.resolve && !options.yes
						? await options.resolve(path, `Customized file: ${path}`)
						: false;
				if (!take) {
					preserved.push(path);
					continue;
				}
			}
			deletions.push(path);
		} catch (error) {
			if (isMissing(error)) continue;
			warnings.push(`${path} was preserved: ${errorMessage(error)}`);
		}
	}
	const changes = lock.initChanges;
	let agentsText: string | null = null;
	let agentsNext: string | null = null;
	let claudeText: string | null = null;
	let claudeNext: string | null = null;
	const stylesheetNext = new Map<string, string>();
	const hookRestores = new Map<string, string | null>();
	const mcpRestores = new Map<
		string,
		{
			original: string | null;
			hash: string;
			format: "json" | "toml";
			directoryCreated: boolean;
		}
	>();
	if (!changes)
		warnings.push(
			"AGENTS.md, CLAUDE.md and stylesheet changes cannot be restored because this lock predates change tracking.",
		);
	if (changes) {
		for (const [path, entry] of Object.entries(changes.hookConfigs ?? {})) {
			await safeProjectPath(cwd, path);
			hookRestores.set(path, entry.original);
		}
		for (const [path, entry] of Object.entries(changes.mcpConfigs ?? {})) {
			await safeProjectPath(cwd, path);
			const agent = lock.agents.find(
				(id) => adapters[id].mcpConfigPath === path,
			);
			if (agent)
				mcpRestores.set(path, {
					original: entry.original,
					hash: entry.installedHash,
					format: adapters[agent].mcpConfigFormat,
					directoryCreated: Boolean(entry.directoryCreated),
				});
		}
		try {
			const path = await safeProjectPath(cwd, "AGENTS.md");
			agentsText = await readFile(path, "utf8");
			const block = managedBlockContent(agentsText);
			if (
				changes.managedBlockHash &&
				block &&
				fingerprint(block) !== changes.managedBlockHash
			)
				console.warn(
					"The managed AGENTS.md block has edits that will be removed.",
				);
			agentsNext = removeManagedBlock(agentsText) ?? "";
			if (changes.agentsMdSeparatorAdded) {
				const eol = agentsNext.includes("\r\n") ? "\r\n" : "\n";
				if (agentsNext.endsWith(eol))
					agentsNext = agentsNext.slice(0, -eol.length);
			}
		} catch (error) {
			if (
				error instanceof Error &&
				/AGENTS\.md has .*forge614-design managed/.test(error.message)
			)
				throw error;
			if (!isMissing(error))
				warnings.push(`AGENTS.md was preserved: ${errorMessage(error)}`);
		}
		if (changes.claudeImportAdded) {
			try {
				await safeProjectPath(cwd, "CLAUDE.md");
				claudeText = await readFile(join(cwd, "CLAUDE.md"), "utf8");
				if (hasClaudeImport(claudeText))
					claudeNext = removeClaudeImport(claudeText);
				if (claudeNext !== null && changes.claudeImportSeparatorAdded) {
					const eol = claudeNext.includes("\r\n") ? "\r\n" : "\n";
					if (claudeNext.endsWith(eol))
						claudeNext = claudeNext.slice(0, -eol.length);
				}
			} catch (error) {
				if (!isMissing(error))
					warnings.push(`CLAUDE.md was preserved: ${errorMessage(error)}`);
			}
		}
		for (const [path, entry] of Object.entries(changes.stylesheetImports)) {
			try {
				const absolute = await safeProjectPath(cwd, path);
				const source = await readFile(absolute, "utf8");
				const line = `@import "${entry.importPath}";`;
				const occurrences = source.split(line).length - 1;
				if (occurrences !== 1) {
					warnings.push(
						`${path} was preserved because its managed import is ${occurrences ? "duplicated" : "missing"}.`,
					);
					continue;
				}
				const eol = source.includes("\r\n") ? "\r\n" : "\n";
				let next = source.replace(`${line}${eol}`, "").replace(line, "");
				if (entry.separatorAdded && next.endsWith(eol))
					next = next.slice(0, -eol.length);
				stylesheetNext.set(path, next);
			} catch (error) {
				if (!isMissing(error))
					warnings.push(`${path} was preserved: ${errorMessage(error)}`);
			}
		}
	}
	for (const directory of changes?.createdDirectories ?? [])
		await safeProjectPath(cwd, directory);
	// All paths and markers are checked before the first destructive operation.
	for (const path of deletions) await safeProjectPath(cwd, path);
	for (const path of stylesheetNext.keys()) await safeProjectPath(cwd, path);
	for (const path of mcpRestores.keys()) await safeProjectPath(cwd, path);
	if (agentsText !== null) await safeProjectPath(cwd, "AGENTS.md");
	if (claudeText !== null) await safeProjectPath(cwd, "CLAUDE.md");
	for (const path of deletions) {
		try {
			const absolute = await safeProjectPath(cwd, path);
			await rm(absolute);
			if (lock.initChanges?.hookConfigs?.[path]?.directoryCreated)
				await removeEmptyDirectories(dirname(absolute), cwd);
		} catch (error) {
			warnings.push(`${path} was preserved: ${errorMessage(error)}`);
		}
	}
	for (const [path, original] of hookRestores) {
		try {
			const id = lock.agents.find(
				(agent) => adapters[agent].configPath === path,
			);
			if (!id) continue;
			await adapters[id].uninstall(cwd, lock.hookCommand, original);
			const absolute = await safeProjectPath(cwd, path);
			if (lock.initChanges?.hookConfigs?.[path]?.directoryCreated)
				await removeEmptyDirectories(dirname(absolute), cwd);
		} catch (error) {
			warnings.push(`${path} was preserved: ${errorMessage(error)}`);
		}
	}
	for (const [path, entry] of mcpRestores) {
		try {
			const absolute = await safeProjectPath(cwd, path);
			const current = await readFile(absolute, "utf8");
			const next =
				mcpConfigFingerprint(current) === entry.hash
					? entry.original
					: entry.format === "json"
						? removeMcpJson(path, current, entry.original)
						: removeCodexMcpToml(path, current, entry.original);
			if (next === null) await rm(absolute);
			else await writeFile(absolute, next, "utf8");
			if (entry.directoryCreated)
				await removeEmptyDirectories(dirname(absolute), cwd);
		} catch (error) {
			if (!isMissing(error))
				warnings.push(`${path} was preserved: ${errorMessage(error)}`);
		}
	}
	if (changes) {
		if (agentsNext !== null)
			try {
				const path = await safeProjectPath(cwd, "AGENTS.md");
				if (changes.agentsMdCreated && agentsNext.trim() === "") await rm(path);
				else await writeFile(path, agentsNext);
			} catch (error) {
				warnings.push(`AGENTS.md was preserved: ${errorMessage(error)}`);
			}
		if (claudeNext !== null)
			try {
				await writeFile(await safeProjectPath(cwd, "CLAUDE.md"), claudeNext);
			} catch (error) {
				warnings.push(`CLAUDE.md was preserved: ${errorMessage(error)}`);
			}
		for (const [path, content] of stylesheetNext)
			try {
				await writeFile(await safeProjectPath(cwd, path), content);
			} catch (error) {
				warnings.push(`${path} was preserved: ${errorMessage(error)}`);
			}
	}
	await rm(await safeProjectPath(cwd, "forge614-design.lock"));
	for (const directory of [...(changes?.createdDirectories ?? [])].sort(
		(left, right) => right.length - left.length,
	))
		await removeEmptyDirectory(await safeProjectPath(cwd, directory));
	if (preserved.length)
		console.warn(`Preserved customized files: ${preserved.join(", ")}`);
	for (const warning of warnings) console.warn(warning);
	if (changes?.packages.length)
		console.log(
			`Theme packages were not uninstalled: ${changes.packages.join(", ")}`,
		);
}

async function removeEmptyDirectory(path: string): Promise<void> {
	try {
		if ((await readdir(path)).length === 0) await rmdir(path);
	} catch (error) {
		if (
			!isMissing(error) &&
			!(
				error &&
				typeof error === "object" &&
				"code" in error &&
				error.code === "ENOTEMPTY"
			)
		)
			throw error;
	}
}

async function removeEmptyDirectories(
	path: string,
	root: string,
): Promise<void> {
	const canonicalRoot = await realpath(root);
	let current: string;
	try {
		current = await realpath(path);
	} catch {
		return;
	}
	while (current !== canonicalRoot) {
		const relativePath = relative(canonicalRoot, current);
		if (
			!relativePath ||
			relativePath === ".." ||
			relativePath.startsWith(`..${sep}`) ||
			isAbsolute(relativePath)
		)
			return;
		try {
			if ((await readdir(current)).length) return;
			await rmdir(current);
		} catch (error) {
			if (!isMissing(error)) return;
		}
		current = dirname(current);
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
