import { extname, relative, resolve } from "node:path";
import type { CheckContext } from "./types";

const extensions = [".tsx", ".ts", ".jsx", ".js", ".mjs", ".cjs"];

export function resolveProjectImportPaths(
	specifier: string,
	sourcePath: string,
	context: CheckContext,
): string[] {
	const bases: string[] = [];
	if (specifier.startsWith(".")) {
		bases.push(resolve(context.cwd, sourcePath, "..", specifier));
	} else {
		for (const [alias, targets] of Object.entries(context.tsconfigPaths)) {
			const star = alias.indexOf("*");
			const prefix = star < 0 ? alias : alias.slice(0, star);
			if (!specifier.startsWith(prefix) || (star < 0 && specifier !== alias))
				continue;
			const suffix = star < 0 ? "" : specifier.slice(prefix.length);
			for (const target of targets)
				bases.push(resolve(context.cwd, target.replace("*", suffix)));
		}
		if (specifier.startsWith("components/"))
			bases.push(resolve(context.cwd, specifier));
	}
	const resolved: string[] = [];
	for (const base of bases) {
		const relativeBase = normalize(relative(context.cwd, base));
		const candidates = extname(base)
			? [relativeBase]
			: [
					relativeBase,
					...extensions.map((extension) => `${relativeBase}${extension}`),
					...extensions.map((extension) => `${relativeBase}/index${extension}`),
				];
		for (const candidate of candidates) {
			if (
				context.projectFiles.has(candidate) ||
				Object.hasOwn(context.lock.files, candidate)
			)
				resolved.push(candidate);
		}
		if (
			!candidates.some(
				(candidate) =>
					context.projectFiles.has(candidate) ||
					Object.hasOwn(context.lock.files, candidate),
			)
		)
			resolved.push(relativeBase);
	}
	return [...new Set(resolved)];
}

export function normalizeProjectPath(value: string): string {
	return normalize(value);
}

function normalize(value: string): string {
	return value.replaceAll("\\", "/").replace(/^\.\//, "");
}
