import { readFile } from "node:fs/promises";
import { fingerprint } from "../fingerprint";
import type { AgentId } from "../lock";
import { readLock } from "../lock";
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
		if (manifest.version === existing.themeVersion) return existing;
		console.log(
			`A newer ${options.theme} version is available (${manifest.version}). Run forge614-design update.`,
		);
		return existing;
	}
	return installTheme(options);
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
