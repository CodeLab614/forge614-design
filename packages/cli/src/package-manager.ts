import { existsSync } from "node:fs";
import { resolve } from "node:path";

export function packageManagerCommand(
	cwd: string,
	packages: string[],
): [string, string[]] {
	const commands: [string, string, string[]][] = [
		["bun.lock", "bun", ["add", ...packages]],
		["bun.lockb", "bun", ["add", ...packages]],
		["pnpm-lock.yaml", "pnpm", ["add", ...packages]],
		["yarn.lock", "yarn", ["add", ...packages]],
		["package-lock.json", "npm", ["install", ...packages]],
	];
	const selected = commands.find(([lockfile]) =>
		existsSync(resolve(cwd, lockfile)),
	);
	if (!selected)
		throw new Error(
			"Cannot detect the project package manager; create its lockfile and retry.",
		);
	return [selected[1], selected[2]];
}
