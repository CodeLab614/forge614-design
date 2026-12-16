import { readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import { safeProjectPath } from "./install/safe-project-path";
import { semverPattern } from "./semver";

export const AgentIdSchema = z.enum(["claude-code", "codex", "cursor"]);
export type AgentId = z.infer<typeof AgentIdSchema>;

const relativeKey = z
	.string()
	.min(1)
	.refine(
		(value) =>
			!value.startsWith("/") &&
			!value.includes("\\") &&
			!value.split("/").includes("..") &&
			!value.split("/").includes(""),
		"Expected a safe project-relative path.",
	);

const InitChangesSchema = z.object({
	agentsMdCreated: z.boolean(),
	agentsMdSeparatorAdded: z.boolean(),
	claudeImportAdded: z.boolean(),
	claudeImportSeparatorAdded: z.boolean(),
	packages: z.array(z.string()),
	createdDirectories: z.array(relativeKey).optional(),
	stylesheetImports: z.record(
		relativeKey,
		z.object({ importPath: z.string(), separatorAdded: z.boolean() }),
	),
	hookConfigs: z
		.record(
			z.string(),
			z.object({
				original: z.string().nullable(),
				installedHash: z.string().regex(/^[a-f0-9]{64}$/),
				directoryCreated: z.boolean().optional(),
			}),
		)
		.optional(),
	mcpConfigs: z
		.record(
			z.string(),
			z.object({
				original: z.string().nullable(),
				installedHash: z.string().regex(/^[a-f0-9]{64}$/),
				directoryCreated: z.boolean().optional(),
			}),
		)
		.optional(),
	managedBlockHash: z
		.string()
		.regex(/^[a-f0-9]{64}$/)
		.optional(),
});

export const LockSchema = z.object({
	theme: z.string().min(1),
	themeVersion: z.string().regex(semverPattern),
	registryVersion: z.string().regex(semverPattern),
	registryUrl: z.string().url(),
	agents: z.array(AgentIdSchema),
	hookCommand: z.string().min(1),
	files: z.record(relativeKey, z.string().regex(/^[a-f0-9]{64}$/)),
	retained: z
		.record(relativeKey, z.string().regex(/^[a-f0-9]{64}$/))
		.optional(),
	initChanges: InitChangesSchema.optional(),
});
export type Lock = z.infer<typeof LockSchema>;

const lockFileName = "forge614-design.lock";

export async function readLock(cwd: string): Promise<Lock | null> {
	let contents: string;
	try {
		contents = await readFile(await safeProjectPath(cwd, lockFileName), "utf8");
	} catch (error) {
		if (
			typeof error === "object" &&
			error !== null &&
			"code" in error &&
			error.code === "ENOENT"
		) {
			return null;
		}
		throw error;
	}

	let value: unknown;
	try {
		value = JSON.parse(contents);
	} catch (error) {
		throw new Error(`Invalid JSON in ${lockFileName}.`, { cause: error });
	}

	const result = LockSchema.safeParse(value);
	if (!result.success) {
		throw new Error(`Invalid ${lockFileName}: ${result.error.message}`, {
			cause: result.error,
		});
	}
	return result.data;
}

function sortKeysRecursively(value: unknown): unknown {
	if (Array.isArray(value)) {
		return value.map(sortKeysRecursively);
	}
	if (typeof value !== "object" || value === null) {
		return value;
	}

	return Object.fromEntries(
		Object.entries(value)
			.sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
			.map(([key, nested]) => [key, sortKeysRecursively(nested)]),
	);
}

export async function writeLock(cwd: string, lock: Lock): Promise<void> {
	const parsedLock = LockSchema.parse(lock);
	const serialized = `${JSON.stringify(sortKeysRecursively(parsedLock), null, "\t")}\n`;
	await writeFile(await safeProjectPath(cwd, lockFileName), serialized, "utf8");
}
