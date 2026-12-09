import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { IconAttribution } from "../attribution.ts";

export const LOGOS_SHA = "875d71c5a8e4aa90a33f8b3ea15b8945de9cc183";
export const LOGOS_URL = "https://github.com/gilbarbara/logos";
export const SIMPLE_ICONS_URL = "https://github.com/simple-icons/simple-icons";

export interface SimpleIconRecord {
	readonly title: string;
	readonly slug: string;
	readonly aliases?: Readonly<Record<string, unknown>>;
	readonly license?: { readonly type?: string };
	readonly svg: string;
}
export type SimpleIconsIndex = readonly SimpleIconRecord[];
export interface LogosRecord {
	readonly name: string;
	readonly shortname: string;
	readonly files: readonly string[];
	readonly svgs: Readonly<Record<string, string>>;
}
export type LogosIndex = readonly LogosRecord[];

function readJson<T>(path: string): T {
	return JSON.parse(readFileSync(path, "utf8")) as T;
}

export async function loadSimpleIcons(
	root?: string,
): Promise<SimpleIconsIndex> {
	const packageRoot =
		root ?? dirname(createRequire(import.meta.url).resolve("simple-icons"));
	const dataPath = existsSync(join(packageRoot, "simple-icons.json"))
		? join(packageRoot, "simple-icons.json")
		: join(packageRoot, "data/simple-icons.json");
	const iconsDir = existsSync(join(packageRoot, "icons"))
		? join(packageRoot, "icons")
		: join(dirname(dataPath), "../icons");
	return readJson<Omit<SimpleIconRecord, "svg">[]>(dataPath).map((record) => ({
		...record,
		svg: readFileSync(join(iconsDir, `${record.slug}.svg`), "utf8"),
	}));
}

export async function loadLogos(options: {
	readonly sha: string;
	readonly cacheDir: string;
	readonly root?: string;
}): Promise<LogosIndex> {
	const sourceRoot =
		options.root ?? join(options.cacheDir, `logos-${options.sha}`);
	if (!options.root && !existsSync(join(sourceRoot, "logos.json"))) {
		mkdirSync(options.cacheDir, { recursive: true });
		const archive = join(options.cacheDir, `logos-${options.sha}.tar.gz`);
		const staging = join(options.cacheDir, `.logos-${options.sha}-staging`);
		const response = await fetch(
			`https://codeload.github.com/gilbarbara/logos/tar.gz/${options.sha}`,
		);
		if (!response.ok)
			throw new Error(
				`No se pudo descargar gilbarbara/logos (${response.status}).`,
			);
		writeFileSync(archive, new Uint8Array(await response.arrayBuffer()));
		mkdirSync(staging, { recursive: true });
		try {
			execFileSync("tar", [
				"-xzf",
				archive,
				"-C",
				staging,
				"--strip-components=1",
			]);
			if (existsSync(sourceRoot))
				rmSync(sourceRoot, { recursive: true, force: true });
			renameSync(staging, sourceRoot);
		} finally {
			if (existsSync(archive)) rmSync(archive, { force: true });
			if (existsSync(staging))
				rmSync(staging, { recursive: true, force: true });
		}
	}
	const records = readJson<Omit<LogosRecord, "svgs">[]>(
		join(sourceRoot, "logos.json"),
	);
	return records.map((record) => ({
		...record,
		svgs: Object.fromEntries(
			record.files.flatMap((file) => {
				const path = join(sourceRoot, "logos", file);
				return existsSync(path) ? [[file, readFileSync(path, "utf8")]] : [];
			}),
		),
	}));
}

export function sourceAttribution(
	source: "simple-icons" | "logos",
	original: string,
	license: IconAttribution["license"] = "CC0-1.0",
): IconAttribution {
	return source === "simple-icons"
		? {
				source: "Simple Icons",
				author: "Simple Icons contributors",
				license,
				url: SIMPLE_ICONS_URL,
				original,
			}
		: {
				source: "SVG Logos",
				author: "Gil Barbara",
				license: "CC0-1.0",
				url: LOGOS_URL,
				original,
			};
}

export const moduleDirectory = dirname(fileURLToPath(import.meta.url));
