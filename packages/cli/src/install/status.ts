import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fingerprint } from "../fingerprint";
import { readLock } from "../lock";

export async function projectStatus(cwd: string): Promise<{
	theme: string;
	version: string;
	customized: string[];
	missing: string[];
}> {
	const lock = await readLock(cwd);
	if (!lock) throw new Error("No theme is installed. Run init first.");
	const customized: string[] = [];
	const missing: string[] = [];
	for (const [path, expected] of Object.entries(lock.files)) {
		try {
			const content = await readFile(join(cwd, path));
			if (fingerprint(content) !== expected) customized.push(path);
		} catch (error) {
			if (
				typeof error === "object" &&
				error !== null &&
				"code" in error &&
				error.code === "ENOENT"
			)
				missing.push(path);
			else throw error;
		}
	}
	return {
		theme: lock.theme,
		version: lock.themeVersion,
		customized: customized.sort(),
		missing: missing.sort(),
	};
}
