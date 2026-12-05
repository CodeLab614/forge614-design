import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { type ProbeResult, probeRun } from "../probes/run.ts";
import { isTestFile } from "../probes/test-file.ts";

const PACKAGE_DIR = "packages/icons";
const SOURCE_DIR = join(PACKAGE_DIR, "src");
const ENTRYPOINTS = {
	native: "./src/native/index.ts",
	web: "./src/web/index.ts",
} as const;
const ALLOWED_IMPORTS = {
	native: ["react", "react-native-svg"],
	web: ["react"],
	shared: [],
} as const;

function sourceFiles(): readonly string[] {
	const found: string[] = [];
	const walk = (directory: string): void => {
		for (const entry of [...readdirSync(directory)].sort()) {
			const full = join(directory, entry);
			if (statSync(full).isDirectory()) walk(full);
			else if (
				(entry.endsWith(".ts") || entry.endsWith(".tsx")) &&
				!isTestFile(entry)
			)
				found.push(full.split(sep).join("/"));
		}
	};
	walk(SOURCE_DIR);
	return found;
}

function importsOf(content: string): readonly string[] {
	return [
		...content.matchAll(/^\s*(?:import|export)[^"']*from\s+["']([^"']+)["']/gm),
	]
		.map((match) => match[1])
		.filter((specifier): specifier is string => specifier !== undefined);
}

function platformOf(file: string): "web" | "native" | "shared" {
	for (const platform of ["web", "native"] as const) {
		if (file.includes(`/${platform}/`)) return platform;
	}
	return "shared";
}

export function probeSurface(): ProbeResult {
	const run = probeRun("superficie");
	const manifest = JSON.parse(
		readFileSync(join(PACKAGE_DIR, "package.json"), "utf8"),
	) as {
		exports?: { "."?: Record<string, unknown> };
	};
	const conditions = manifest.exports?.["."];
	run.equal(
		conditions?.["react-native"],
		ENTRYPOINTS.native,
		"entrypoint nativo de exports",
	);
	run.equal(conditions?.default, ENTRYPOINTS.web, "entrypoint web de exports");
	run.equal(
		Object.keys(conditions ?? {}).at(-1),
		"default",
		"default es la última condición",
	);
	for (const entrypoint of Object.values(ENTRYPOINTS)) {
		run.check(
			existsSync(join(PACKAGE_DIR, entrypoint)),
			`existe ${entrypoint}`,
		);
	}
	const files = sourceFiles();
	run.check(files.length > 0, "no se encontró ningún fichero en src/");
	for (const file of files) {
		const platform = platformOf(file);
		const forbidden =
			platform === "shared"
				? ["web", "native"]
				: [platform === "web" ? "native" : "web"];
		for (const specifier of importsOf(readFileSync(file, "utf8"))) {
			if (specifier.startsWith(".")) {
				for (const other of forbidden)
					run.check(
						!specifier.includes(`/${other}/`),
						`${file} importa código de ${other}`,
					);
			} else {
				run.check(
					ALLOWED_IMPORTS[platform].includes(specifier as never),
					`${file} importa "${specifier}" fuera de su frontera`,
				);
			}
		}
	}
	for (const name of ["contract.ts", "geometry.ts", "resolve.ts"] as const) {
		const path = join(SOURCE_DIR, name);
		run.check(existsSync(path), `${path} existe`);
		if (existsSync(path))
			run.deepEqual(
				importsOf(readFileSync(path, "utf8")).filter(
					(item) => !item.startsWith("."),
				),
				[],
				`${name} no importa módulos externos`,
			);
	}
	return run.result();
}

export function inspectedFileCount(): number {
	return sourceFiles().length;
}
