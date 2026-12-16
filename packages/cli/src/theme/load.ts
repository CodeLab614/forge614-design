import { access, readFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, win32 } from "node:path";
import type { ThemeManifest } from "./manifest";
import { ThemeManifestSchema } from "./manifest";

export async function loadTheme(dir: string): Promise<ThemeManifest> {
	const manifestPath = join(dir, "theme.json");
	let source: string;
	try {
		source = await readFile(manifestPath, "utf8");
	} catch (error) {
		throw new Error(
			`Unable to read theme manifest at "${manifestPath}": ${errorMessage(error)}`,
		);
	}

	let value: unknown;
	try {
		value = JSON.parse(source);
	} catch (error) {
		throw new Error(
			`Invalid JSON in theme manifest at "${manifestPath}": ${errorMessage(error)}`,
		);
	}

	const parsed = ThemeManifestSchema.safeParse(value);
	if (!parsed.success) {
		throw new Error(
			`Invalid theme manifest at "${manifestPath}": ${parsed.error.message}`,
		);
	}

	for (const component of parsed.data.components) {
		for (const file of component.files) {
			if (
				isAbsolute(file) ||
				win32.isAbsolute(file) ||
				file.split(/[\\/]/).includes("..")
			) {
				throw new Error(
					`Invalid theme file path "${file}" in "${manifestPath}": paths must stay inside the theme directory.`,
				);
			}
			const root = resolve(dir);
			const filePath = resolve(root, file);
			const relativePath = relative(root, filePath);
			if (
				relativePath.startsWith(
					`..${process.platform === "win32" ? "\\" : "/"}`,
				) ||
				relativePath === ".."
			) {
				throw new Error(
					`Invalid theme file path "${file}" in "${manifestPath}": paths must stay inside the theme directory.`,
				);
			}
			try {
				await access(filePath);
			} catch {
				throw new Error(
					`Theme file listed by "${manifestPath}" does not exist: "${filePath}"`,
				);
			}
		}
	}

	return parsed.data;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
