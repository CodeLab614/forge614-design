/**
 * Lectura y escritura en disco de los ADRs, sus índices y sus plantillas. Todo lo demás es puro.
 */

import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";

import { ADR_ROOT, LANGUAGES, type Language } from "./contract.ts";
import type { AdrSource } from "./index-builder.ts";

export const INDEX_FILE = "README.md";
export const TEMPLATE_DIRECTORY = "scripts/adr/templates";

export function languageDirectory(root: string, language: Language): string {
	return join(root, ADR_ROOT, language);
}

/** Todos los `.md` de `docs/adr/<idioma>/` salvo el índice. */
export function readAdrSources(root: string): AdrSource[] {
	return LANGUAGES.flatMap((language) => {
		const directory = languageDirectory(root, language);
		if (!existsSync(directory)) {
			return [];
		}
		return readdirSync(directory)
			.filter((fileName) => fileName.endsWith(".md") && fileName !== INDEX_FILE)
			.sort()
			.map((fileName) => ({
				language,
				fileName,
				content: readFileSync(join(directory, fileName), "utf8"),
			}));
	});
}

export function readIndex(
	root: string,
	language: Language,
): string | undefined {
	const path = join(languageDirectory(root, language), INDEX_FILE);
	return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

export function writeIndex(
	root: string,
	language: Language,
	content: string,
): void {
	writeFileSync(
		join(languageDirectory(root, language), INDEX_FILE),
		content,
		"utf8",
	);
}

export function readTemplate(
	root: string,
	language: Language,
): string | undefined {
	const path = join(root, TEMPLATE_DIRECTORY, `${language}.md`);
	return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

/** Crea el ADR; falla si el fichero ya existe, nunca lo sobrescribe. */
export function writeNewAdr(
	root: string,
	language: Language,
	fileName: string,
	content: string,
): void {
	const directory = languageDirectory(root, language);
	mkdirSync(directory, { recursive: true });
	writeFileSync(join(directory, fileName), content, {
		encoding: "utf8",
		flag: "wx",
	});
}
