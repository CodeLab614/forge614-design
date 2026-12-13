import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { semverPattern } from "./semver";

export const AgentIdSchema = z.enum(["claude-code", "codex", "cursor"]);
export type AgentId = z.infer<typeof AgentIdSchema>;

export const LockSchema = z.object({
	theme: z.string().min(1),
	themeVersion: z.string().regex(semverPattern),
	registryVersion: z.string().regex(semverPattern),
	registryUrl: z.string().url(),
	agents: z.array(AgentIdSchema),
	hookCommand: z.string().min(1),
	files: z.record(z.string(), z.string().regex(/^[a-f0-9]{64}$/)),
});
export type Lock = z.infer<typeof LockSchema>;

const lockFileName = "forge614-design.lock";

export async function readLock(cwd: string): Promise<Lock | null> {
	let contents: string;
	try {
		contents = await readFile(join(cwd, lockFileName), "utf8");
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
	await writeFile(join(cwd, lockFileName), serialized, "utf8");
}
