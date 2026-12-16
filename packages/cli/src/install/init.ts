import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fingerprint } from "../fingerprint";
import { adapters } from "../hooks/adapters";
import { hookEntriesFingerprint } from "../hooks/fingerprint";
import { mergeHooksJson } from "../hooks/merge-json";
import type { AgentId } from "../lock";
import { readLock, writeLock } from "../lock";
import {
	mcpConfigFingerprint,
	mergeCodexMcpToml,
	mergeMcpJson,
} from "../mcp/project-config";
import { createRegistryClient } from "../registry/client";
import { ThemeManifestSchema } from "../theme/manifest";
import { managedBlockContent } from "./agents-md";
import { installTheme } from "./install";
import { safeProjectPath } from "./safe-project-path";

export async function initTheme(options: {
	cwd: string;
	theme: string;
	registry: string;
	agents: AgentId[];
	hookCommand: string;
	resolveConflict?: (
		file: string,
	) => "overwrite" | "abort" | Promise<"overwrite" | "abort">;
	installPackages?: (packages: string[]) => void | Promise<void>;
	resolve?: (file: string, diff: string) => Promise<"keep" | "take">;
}) {
	const existing = await readLock(options.cwd);
	await validateHookConfigs(options.cwd, [
		...new Set([...(existing?.agents ?? []), ...options.agents]),
	]);
	await validateMcpConfigs(
		options.cwd,
		[...new Set([...(existing?.agents ?? []), ...options.agents])],
		existing?.initChanges?.mcpConfigs ?? {},
	);
	if (existing?.theme === options.theme) {
		await warnAboutEditedManagedBlock(options.cwd, existing);
		const client = createRegistryClient(options.registry);
		const manifestItem = await client.getItem(
			`theme/${options.theme}/manifest`,
		);
		const manifestFile = manifestItem.files.find((file) =>
			file.target.endsWith("/theme.json"),
		);
		if (!manifestFile) throw new Error("Registry theme manifest is missing.");
		const manifest = ThemeManifestSchema.parse(
			JSON.parse(manifestFile.content),
		);
		if (manifest.version === existing.themeVersion)
			return configureHooks(
				options.cwd,
				existing,
				options.agents,
				options.hookCommand,
			);
		console.log(
			`A newer ${options.theme} version is available (${manifest.version}). Run forge614-design update.`,
		);
		return configureHooks(
			options.cwd,
			existing,
			options.agents,
			options.hookCommand,
		);
	}
	const lock = await installTheme(options);
	return configureHooks(options.cwd, lock, options.agents, options.hookCommand);
}

async function validateMcpConfigs(
	cwd: string,
	agents: AgentId[],
	tracked: NonNullable<
		NonNullable<Awaited<ReturnType<typeof readLock>>>["initChanges"]
	>["mcpConfigs"] = {},
): Promise<void> {
	for (const id of agents) {
		const adapter = adapters[id];
		const path = adapter.mcpConfigPath;
		let content: string | null = null;
		try {
			content = await readFile(await safeProjectPath(cwd, path), "utf8");
		} catch (error) {
			if (!isMissing(error)) throw error;
		}
		if (adapter.mcpConfigFormat === "json")
			mergeMcpJson(path, content, "forge614-design", Boolean(tracked?.[path]));
		else
			mergeCodexMcpToml(
				path,
				content,
				"forge614-design",
				Boolean(tracked?.[path]),
			);
	}
}

async function validateHookConfigs(
	cwd: string,
	agents: AgentId[],
): Promise<void> {
	for (const id of agents) {
		const path = adapters[id].configPath;
		let content: string | null = null;
		try {
			content = await readFile(await safeProjectPath(cwd, path), "utf8");
		} catch (error) {
			if (!isMissing(error)) throw error;
		}
		mergeHooksJson(content, { hooks: { [id]: [{ command: "validation" }] } });
	}
}

async function configureHooks(
	cwd: string,
	lock: NonNullable<Awaited<ReturnType<typeof readLock>>>,
	chosen: AgentId[],
	command: string,
) {
	const initChanges = {
		...(lock.initChanges ?? {
			agentsMdCreated: false,
			agentsMdSeparatorAdded: false,
			claudeImportAdded: false,
			claudeImportSeparatorAdded: false,
			packages: [],
			stylesheetImports: {},
		}),
		hookConfigs: { ...(lock.initChanges?.hookConfigs ?? {}) },
		mcpConfigs: { ...(lock.initChanges?.mcpConfigs ?? {}) },
	};
	const next = {
		...lock,
		agents: [...new Set([...lock.agents, ...chosen])],
		hookCommand: command,
		initChanges,
	};
	for (const id of new Set([...lock.agents, ...chosen])) {
		const adapter = adapters[id];
		const path = adapter.configPath;
		const absolute = await safeProjectPath(cwd, path);
		let original: string | null = null;
		try {
			original = await readFile(absolute, "utf8");
		} catch (error) {
			if (!isMissing(error)) throw error;
		}
		const prior = initChanges.hookConfigs[path];
		const directory = dirname(absolute);
		let directoryExisted = false;
		try {
			await access(directory);
			directoryExisted = true;
		} catch {}
		if (prior && lock.hookCommand !== command)
			await adapter.uninstall(cwd, lock.hookCommand, prior.original);
		await adapter.install(cwd, command);
		const installed = await readFile(absolute, "utf8");
		initChanges.hookConfigs[path] = {
			original: prior ? prior.original : original,
			installedHash: hookEntriesFingerprint(installed, id, command),
			directoryCreated: prior?.directoryCreated ?? !directoryExisted,
		};
	}
	for (const id of new Set([...lock.agents, ...chosen])) {
		const adapter = adapters[id];
		const path = adapter.mcpConfigPath;
		const absolute = await safeProjectPath(cwd, path);
		let original: string | null = null;
		try {
			original = await readFile(absolute, "utf8");
		} catch (error) {
			if (!isMissing(error)) throw error;
		}
		const prior = initChanges.mcpConfigs?.[path];
		const directory = dirname(absolute);
		let directoryExisted = false;
		try {
			await access(directory);
			directoryExisted = true;
		} catch {}
		const installed =
			adapter.mcpConfigFormat === "json"
				? mergeMcpJson(path, original, command, Boolean(prior))
				: mergeCodexMcpToml(path, original, command, Boolean(prior));
		await mkdir(directory, { recursive: true });
		await writeFile(absolute, installed, "utf8");
		initChanges.mcpConfigs[path] = {
			original: prior ? prior.original : original,
			installedHash: mcpConfigFingerprint(installed),
			directoryCreated:
				prior?.directoryCreated ??
				(!directoryExisted ||
					Boolean(
						initChanges.hookConfigs[adapter.configPath]?.directoryCreated,
					)),
		};
	}
	await writeLock(cwd, next);
	return next;
}

async function warnAboutEditedManagedBlock(
	cwd: string,
	lock: NonNullable<Awaited<ReturnType<typeof readLock>>>,
): Promise<void> {
	const expected = lock.initChanges?.managedBlockHash;
	if (!expected) return;
	let text: string;
	try {
		text = await readFile(await safeProjectPath(cwd, "AGENTS.md"), "utf8");
	} catch (error) {
		if (isMissing(error)) return;
		throw error;
	}
	const block = managedBlockContent(text);
	if (block && fingerprint(block) !== expected)
		console.warn(
			"The managed AGENTS.md block has edits that will be replaced.",
		);
}

function isMissing(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		error.code === "ENOENT"
	);
}
