import { lstat, realpath } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep, win32 } from "node:path";

export async function safeProjectPath(
	cwd: string,
	rel: string,
): Promise<string> {
	const root = await realpath(resolve(cwd));
	if (
		!rel ||
		isAbsolute(rel) ||
		win32.isAbsolute(rel) ||
		rel.includes("\\") ||
		rel.split("/").some((part) => !part || part === "..")
	)
		throw new Error(`Unsafe project-relative path: "${rel}".`);
	const target = resolve(root, rel);
	const relToRoot = relative(root, target);
	if (
		relToRoot === ".." ||
		relToRoot.startsWith(`..${sep}`) ||
		isAbsolute(relToRoot)
	)
		throw new Error(`Path resolves outside the project: "${rel}".`);
	let current = target;
	while (current !== root && current.startsWith(`${root}${sep}`)) {
		try {
			const info = await lstat(current);
			if (info.isSymbolicLink())
				throw new Error(`Path contains a symbolic link: "${rel}".`);
			const actual = await realpath(current);
			const actualRel = relative(root, actual);
			if (
				actualRel === ".." ||
				actualRel.startsWith(`..${sep}`) ||
				isAbsolute(actualRel)
			)
				throw new Error(`Path resolves outside the project: "${rel}".`);
		} catch (error) {
			if (!isMissing(error)) throw error;
		}
		current = dirname(current);
	}
	return target;
}

function isMissing(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		error.code === "ENOENT"
	);
}
