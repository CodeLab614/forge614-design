import { lstat, readFile, realpath } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";

const protectedFiles = new Set([
	"forge614-design.lock",
	"forge614-design.config.json",
	".claude/settings.json",
	".claude/settings.local.json",
	".codex/hooks.json",
	".codex/config.toml",
	".codex/requirements.toml",
	"requirements.toml",
	".cursor/hooks.json",
]);
const managedStart = "<!-- forge614-design:start -->";
const managedEnd = "<!-- forge614-design:end -->";

export async function resolveProjectPath(
	cwd: string,
	input: string,
): Promise<{
	relative: string;
	absolute: string;
	unresolved?: boolean;
} | null> {
	const root = await realpath(resolve(cwd));
	const candidate = resolve(root, input);
	let actual: string | undefined;
	try {
		actual = await realpath(candidate);
	} catch (error) {
		if (!isMissing(error)) throw error;
		try {
			if ((await lstat(candidate)).isSymbolicLink())
				return {
					relative: relative(root, candidate).split(sep).join("/"),
					absolute: candidate,
					unresolved: true,
				};
		} catch (lstatError) {
			if (!isMissing(lstatError)) throw lstatError;
		}
		let parent = dirname(candidate);
		const suffix = [candidate.slice(parent.length + 1)];
		while (parent !== dirname(parent)) {
			try {
				const resolvedParent = await realpath(parent);
				actual = resolve(resolvedParent, ...suffix.reverse());
				break;
			} catch (parentError) {
				if (!isMissing(parentError)) throw parentError;
				const next = dirname(parent);
				suffix.push(parent.slice(next.length + 1));
				parent = next;
			}
		}
		if (actual === undefined)
			throw new Error(`Cannot resolve project path: ${input}`);
	}
	const rel = relative(root, actual);
	if (rel === ".." || rel.startsWith(`..${sep}`)) return null;
	return { relative: rel.split(sep).join("/"), absolute: actual };
}

export async function isProtectedPath(
	cwd: string,
	input: string,
	content?: string | null,
): Promise<boolean> {
	const target = await resolveProjectPath(cwd, input);
	if (!target) return false;
	if (target.unresolved) return true;
	const rel = target.relative.toLowerCase();
	if (protectedFiles.has(rel)) return true;
	if (rel !== "agents.md") return false;
	let existing: string;
	try {
		existing = await readFile(target.absolute, "utf8");
	} catch (error) {
		if (isMissing(error)) return false;
		throw error;
	}
	const oldBlock = managedBlock(existing);
	if (content === null) return oldBlock !== null;
	if (content === undefined) return oldBlock !== null;
	return oldBlock !== managedBlock(content);
}

function managedBlock(value: string): string | null {
	const start = value.indexOf(managedStart);
	const end = value.indexOf(managedEnd);
	return start >= 0 && end >= start
		? value.slice(start, end + managedEnd.length)
		: null;
}
function isMissing(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		error.code === "ENOENT"
	);
}
