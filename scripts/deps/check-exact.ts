/**
 * `bun run deps:check` — comprueba que todas las dependencias están fijadas a versión exacta.
 *
 * ```
 * bunfig.toml     [install] exact = true, para que `bun add` no vuelva a meter rangos
 * package.json    raíz y cada workspace: dependencies, devDependencies, optionalDependencies,
 *                 overrides y el catálogo (workspaces.catalog y workspaces.catalogs)
 * ```
 *
 * Valen: `1.2.3` (con prerelease o build), `workspace:*`, `catalog:` o `catalog:<nombre>` y el
 * alias `npm:<paquete>@1.2.3`. peerDependencies no se revisa: un rango ahí es lo correcto.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface Manifest {
	readonly path: string;
	readonly json: unknown;
}

const EXACT = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const SECTIONS = [
	"dependencies",
	"devDependencies",
	"optionalDependencies",
	"overrides",
] as const;

/** Si una versión cumple la regla de versión exacta. */
export function isExactSpec(spec: string): boolean {
	if (
		EXACT.test(spec) ||
		spec === "workspace:*" ||
		/^catalog:[\w-]*$/.test(spec)
	) {
		return true;
	}
	const alias = /^npm:(?:@[^/@\s]+\/)?[^/@\s]+@(.+)$/.exec(spec);
	return alias !== null && EXACT.test(alias[1] ?? "");
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: undefined;
}

/** Cada dependencia con rango o versión no exacta, como «ruta: sección › paquete "versión"». */
export function findLooseVersions(manifests: readonly Manifest[]): string[] {
	const problems: string[] = [];
	for (const manifest of manifests) {
		const json = asRecord(manifest.json) ?? {};
		const workspaces = asRecord(json.workspaces);
		const groups: [string, unknown][] = SECTIONS.map((section) => [
			section,
			json[section],
		]);
		groups.push(["workspaces.catalog", workspaces?.catalog]);
		for (const [name, catalog] of Object.entries(
			asRecord(workspaces?.catalogs) ?? {},
		)) {
			groups.push([`workspaces.catalogs.${name}`, catalog]);
		}
		for (const [section, entries] of groups) {
			for (const [dependency, spec] of Object.entries(
				asRecord(entries) ?? {},
			)) {
				if (typeof spec !== "string" || !isExactSpec(spec)) {
					problems.push(
						`${manifest.path}: ${section} › ${dependency} ${JSON.stringify(spec)}`,
					);
				}
			}
		}
	}
	return problems;
}

/** Si `bunfig.toml` deja `exact = true` dentro de `[install]`. */
export function bunfigPinsExact(bunfig: string): boolean {
	let section = "";
	for (const raw of bunfig.split("\n")) {
		const line = raw.replace(/#.*$/, "").trim();
		const header = /^\[([^\]]+)\]$/.exec(line);
		if (header !== null) {
			section = (header[1] ?? "").trim();
		} else if (section === "install" && /^exact\s*=\s*true$/.test(line)) {
			return true;
		}
	}
	return false;
}

/** El package.json de la raíz y el de cada workspace (patrones `carpeta/*`). */
export function readManifests(root: string): Manifest[] {
	const read = (path: string): Manifest => ({
		path,
		json: JSON.parse(readFileSync(join(root, path), "utf8")),
	});
	const rootManifest = read("package.json");
	const workspaces = asRecord(asRecord(rootManifest.json)?.workspaces);
	const patterns = Array.isArray(workspaces?.packages)
		? workspaces.packages
		: [];
	const manifests = [rootManifest];
	for (const pattern of patterns) {
		const directory = /^([\w.-]+(?:\/[\w.-]+)*)\/\*$/.exec(
			String(pattern),
		)?.[1];
		if (directory === undefined) {
			throw new Error(`patrón de workspace no soportado: ${String(pattern)}`);
		}
		if (!existsSync(join(root, directory))) {
			continue;
		}
		for (const entry of readdirSync(join(root, directory)).sort()) {
			const path = `${directory}/${entry}/package.json`;
			if (existsSync(join(root, path))) {
				manifests.push(read(path));
			}
		}
	}
	return manifests;
}

if (import.meta.main) {
	const root = process.cwd();
	const problems = findLooseVersions(readManifests(root));
	const bunfigPath = join(root, "bunfig.toml");
	if (
		!existsSync(bunfigPath) ||
		!bunfigPinsExact(readFileSync(bunfigPath, "utf8"))
	) {
		problems.unshift(
			"bunfig.toml: falta `exact = true` en la sección [install]",
		);
	}
	if (problems.length > 0) {
		console.error(
			`deps:check — hay versiones sin fijar:\n${problems.map((problem) => `  - ${problem}`).join("\n")}`,
		);
		process.exit(1);
	}
	console.log(
		"deps:check — todas las dependencias están fijadas a versión exacta.",
	);
}
