import { readdir, readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import postcss from "postcss";
import ts from "typescript";
import { z } from "zod";
import { readLock } from "../lock";
import { ThemeManifestSchema } from "../theme/manifest";
import { collectProjectClasses, projectUtilities } from "./project-css";
import { createThemeDesignSystem } from "./tailwind-design-system";
import { type CheckContext, ruleIds, type ThemeException } from "./types";

const ConfigSchema = z.object({
	exceptions: z
		.array(
			z.object({
				rule: z.enum(ruleIds),
				path: z.string().min(1),
				reason: z.string().trim().min(1),
			}),
		)
		.default([]),
});

export async function loadCheckContext(cwd: string): Promise<CheckContext> {
	const root = resolve(cwd);
	const lock = await readLock(root);
	const manifestPath = resolve(root, ".agents/forge614-design/theme.json");
	let manifestSource: string | undefined;
	try {
		manifestSource = await readFile(manifestPath, "utf8");
	} catch (error) {
		if (!isMissing(error)) throw error;
	}
	if (!lock || !manifestSource) {
		throw new Error(
			"The theme is not installed: forge614-design.lock and .agents/forge614-design/theme.json are required.",
		);
	}
	const tokensFile = Object.keys(lock.files).find((file) =>
		file.replaceAll("\\", "/").endsWith("tokens.css"),
	);
	if (!tokensFile) {
		throw new Error(
			"The installed theme lock does not list tokens.css; the theme is not installed correctly.",
		);
	}
	let manifestJson: unknown;
	try {
		manifestJson = JSON.parse(manifestSource);
	} catch (error) {
		throw new Error(`Invalid installed theme manifest: ${errorMessage(error)}`);
	}
	const parsedManifest = ThemeManifestSchema.safeParse(manifestJson);
	if (!parsedManifest.success) {
		throw new Error(
			`Invalid installed theme manifest: ${parsedManifest.error.message}`,
		);
	}

	let exceptions: ThemeException[] = [];
	try {
		const configSource = await readFile(
			resolve(root, "forge614-design.config.json"),
			"utf8",
		);
		let configJson: unknown;
		try {
			configJson = JSON.parse(configSource);
		} catch (error) {
			throw new Error(
				`Invalid forge614-design.config.json: ${errorMessage(error)}`,
			);
		}
		const parsedConfig = ConfigSchema.safeParse(configJson);
		if (!parsedConfig.success) {
			throw new Error(
				`Invalid forge614-design.config.json: ${parsedConfig.error.message}`,
			);
		}
		exceptions = parsedConfig.data.exceptions;
	} catch (error) {
		if (!isMissing(error)) throw error;
	}

	const projectFiles = await listProjectFiles(root);
	const lockedFiles = new Set(
		Object.keys(lock.files).map((file) => file.replaceAll("\\", "/")),
	);
	const projectClasses = new Set<string>();
	const utilities: string[] = [];
	for (const file of projectFiles) {
		if (!file.endsWith(".css") || lockedFiles.has(file)) continue;
		let source: string;
		try {
			source = await readFile(resolve(root, file), "utf8");
		} catch {
			continue;
		}
		try {
			const rootNode = postcss.parse(source, { from: file });
			for (const className of collectProjectClasses(rootNode))
				projectClasses.add(className);
			utilities.push(...projectUtilities(rootNode));
		} catch {}
	}
	return {
		cwd: root,
		manifest: parsedManifest.data,
		lock,
		tsconfigPaths: await readTsconfigPaths(root),
		exceptions,
		projectFiles,
		projectClasses,
		tailwindDesignSystem: await createThemeDesignSystem(
			resolve(root, tokensFile),
			utilities,
		),
	};
}

async function listProjectFiles(root: string): Promise<Set<string>> {
	const files = new Set<string>();
	const ignored = new Set([
		"node_modules",
		".git",
		".next",
		".turbo",
		"dist",
		"build",
		"coverage",
	]);
	async function walk(directory: string): Promise<void> {
		let entries: import("node:fs").Dirent[];
		try {
			entries = await readdir(directory, { withFileTypes: true });
		} catch {
			return;
		}
		for (const entry of entries) {
			const absolute = resolve(directory, entry.name);
			if (entry.isDirectory()) {
				if (!ignored.has(entry.name)) await walk(absolute);
			} else if (entry.isFile()) {
				files.add(relative(root, absolute).replaceAll("\\", "/"));
			}
		}
	}
	await walk(root);
	return files;
}

async function readTsconfigPaths(
	cwd: string,
): Promise<Record<string, string[]>> {
	const configPath = resolve(cwd, "tsconfig.json");
	try {
		await readFile(configPath, "utf8");
	} catch (error) {
		if (isMissing(error)) return {};
		throw error;
	}
	try {
		const parsed = ts.getParsedCommandLineOfConfigFile(
			configPath,
			{},
			{
				...ts.sys,
				onUnRecoverableConfigFileDiagnostic(diagnostic) {
					throw new Error(
						ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
					);
				},
			},
		);
		if (!parsed) return {};
		const paths = parsed.options.paths as unknown as
			| Record<string, unknown>
			| undefined;
		if (!paths) return {};
		const configuredBaseUrl =
			parsed.options.pathsBasePath ?? parsed.options.baseUrl;
		const baseUrl =
			typeof configuredBaseUrl === "string" ? configuredBaseUrl : cwd;
		return Object.fromEntries(
			Object.entries(paths).map(([alias, rawTargets]) => [
				alias,
				(Array.isArray(rawTargets) ? rawTargets : [])
					.filter((target): target is string => typeof target === "string")
					.map((target) => relative(cwd, resolve(baseUrl, target))),
			]),
		);
	} catch (error) {
		if (isMissing(error)) return {};
		throw new Error(
			`Unable to read tsconfig at "${configPath}": ${errorMessage(error)}`,
		);
	}
}

function isMissing(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		error.code === "ENOENT"
	);
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
