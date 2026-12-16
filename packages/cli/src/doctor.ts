import { readFile } from "node:fs/promises";
import { fingerprint } from "./fingerprint";
import { adapters } from "./hooks/adapters";
import { hookEntriesFingerprint } from "./hooks/fingerprint";
import { managedBlockContent } from "./install/agents-md";
import { safeProjectPath } from "./install/safe-project-path";
import { readLock } from "./lock";
import {
	claudeReadOnlyToolsMatch,
	codexReadOnlyToolsMatchConfig,
	mcpEntryMatches,
} from "./mcp/project-config";

export async function doctor(cwd: string): Promise<{
	ok: boolean;
	agents: {
		id: string;
		level: string;
		installed: boolean;
		mcpInstalled: boolean;
		trusted?: boolean;
	}[];
	issues: string[];
}> {
	const issues: string[] = [];
	let lock: Awaited<ReturnType<typeof readLock>> = null;
	try {
		lock = await readLock(cwd);
	} catch (error) {
		issues.push(error instanceof Error ? error.message : String(error));
	}
	if (!lock) issues.push("forge614-design.lock is missing or invalid.");
	if (lock) {
		try {
			const source = await readFile(
				await safeProjectPath(cwd, "AGENTS.md"),
				"utf8",
			);
			const block = managedBlockContent(source);
			if (
				!block ||
				(lock.initChanges?.managedBlockHash &&
					fingerprint(block) !== lock.initChanges.managedBlockHash)
			)
				issues.push("AGENTS.md managed block is missing or modified.");
		} catch {
			issues.push("AGENTS.md is missing.");
		}
		let styleFound = false;
		for (const path of Object.keys(lock.initChanges?.stylesheetImports ?? {})) {
			try {
				const content = await readFile(
					await safeProjectPath(cwd, path),
					"utf8",
				);
				const importPath =
					lock.initChanges?.stylesheetImports[path]?.importPath;
				if (importPath && content.includes(`@import "${importPath}";`))
					styleFound = true;
			} catch {}
		}
		if (!styleFound)
			issues.push("The global stylesheet theme import is missing.");
	}
	const agents: {
		id: string;
		level: string;
		installed: boolean;
		mcpInstalled: boolean;
		trusted?: boolean;
	}[] = [];
	for (const id of lock?.agents ?? []) {
		const adapter = adapters[id];
		const configPath = adapter.configPath;
		let installed = false;
		let mcpInstalled = false;
		try {
			const content = await readFile(
				await safeProjectPath(cwd, configPath),
				"utf8",
			);
			const snapshot = lock?.initChanges?.hookConfigs?.[configPath];
			installed = Boolean(
				snapshot &&
					hookEntriesFingerprint(
						content,
						id,
						lock?.hookCommand ?? "forge614-design",
					) === snapshot.installedHash,
			);
			if (!installed)
				issues.push(
					`${configPath} is missing or its registered hook entry was modified.`,
				);
		} catch {
			issues.push(`${configPath} is missing.`);
		}
		const mcpPath = adapter.mcpConfigPath;
		try {
			const content = await readFile(
				await safeProjectPath(cwd, mcpPath),
				"utf8",
			);
			mcpInstalled = mcpEntryMatches(
				mcpPath,
				content,
				lock?.hookCommand ?? "forge614-design",
			);
			if (!mcpInstalled)
				issues.push(
					`${mcpPath} is missing or its forge614-design MCP entry was modified.`,
				);
			if (id === "claude-code" || id === "codex") {
				const approvalPath = id === "claude-code" ? configPath : mcpPath;
				const content = await readFile(
					await safeProjectPath(cwd, approvalPath),
					"utf8",
				).catch(() => "");
				const approvalsMatch =
					id === "claude-code"
						? claudeReadOnlyToolsMatch(content)
						: codexReadOnlyToolsMatchConfig(content);
				if (!approvalsMatch)
					issues.push(
						`${approvalPath} is missing read-only forge614-design MCP tool approvals.`,
					);
			}
		} catch {
			issues.push(`${mcpPath} is missing or invalid.`);
		}
		agents.push({
			id,
			level: adapter.level,
			installed,
			mcpInstalled,
			...(id === "codex" ? { trusted: undefined } : {}),
		});
	}
	return { ok: issues.length === 0, agents, issues };
}
