/**
 * Lectura y aplanado de los catálogos.
 *
 * Un catálogo es un árbol de objetos cuyas hojas son cadenas. Este módulo lo convierte en dos
 * mapas planos:
 *
 * ```
 * shapes     ruta → "string" | "object"     todo el árbol, ramas incluidas
 * messages   ruta → texto                   solo las hojas
 * ```
 *
 * `shapes` existe para una comprobación concreta que `messages` no puede hacer: que una misma ruta
 * no sea una hoja en un idioma y una rama en otro. Ese caso no lo detecta comparar claves —las dos
 * listas podrían coincidir— y produce un `t()` que devuelve texto en español y nada en inglés.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { catalogPath, LOCALES_DIR } from "./constants.ts";
import type { CatalogFile, NodeShape, Problem } from "./types.ts";

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface WalkResult {
	readonly shapes: Map<string, NodeShape>;
	readonly messages: Map<string, string>;
	readonly problems: Problem[];
}

/**
 * Recorre el árbol acumulando forma, mensajes y problemas.
 *
 * Los problemas que detecta aquí son los que hacen que un catálogo sea inválido **por sí solo**,
 * sin compararlo con nadie: una hoja que no es una cadena, un valor vacío, un array.
 */
function walk(
	node: Readonly<Record<string, unknown>>,
	prefix: string,
	into: WalkResult,
): void {
	for (const [key, value] of Object.entries(node)) {
		const path = prefix === "" ? key : `${prefix}.${key}`;

		if (typeof value === "string") {
			into.shapes.set(path, "string");
			if (value.trim() === "") {
				// Un valor vacío es peor que una clave ausente: la ausente la detecta la paridad, y esta
				// pasaría todas las comprobaciones para acabar renderizando un hueco.
				into.problems.push({ scope: path, message: "el valor está vacío" });
			}
			into.messages.set(path, value);
			continue;
		}

		if (isRecord(value)) {
			into.shapes.set(path, "object");
			walk(value, path, into);
			continue;
		}

		into.problems.push({
			scope: path,
			message: `el valor es ${Array.isArray(value) ? "una lista" : String(value === null ? "null" : typeof value)}: una hoja del catálogo tiene que ser una cadena`,
		});
	}
}

/** Lee y analiza el catálogo de una locale. */
export function readCatalog(locale: string, root = "."): CatalogFile {
	const path = catalogPath(locale);
	const absolute = join(root, path);

	if (!existsSync(absolute)) {
		return {
			locale,
			path,
			source: "",
			shapes: new Map(),
			messages: new Map(),
			problems: [
				{
					scope: path,
					message: `\`${locale}\` está en SUPPORTED_LOCALES pero no tiene catálogo`,
				},
			],
		};
	}

	const source = readFileSync(absolute, "utf8");

	let parsed: unknown;
	try {
		parsed = JSON.parse(source);
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error);
		return {
			locale,
			path,
			source,
			shapes: new Map(),
			messages: new Map(),
			problems: [{ scope: path, message: `no es JSON válido: ${detail}` }],
		};
	}

	if (!isRecord(parsed)) {
		return {
			locale,
			path,
			source,
			shapes: new Map(),
			messages: new Map(),
			problems: [
				{
					scope: path,
					message: "la raíz del catálogo tiene que ser un objeto",
				},
			],
		};
	}

	const result: WalkResult = {
		shapes: new Map(),
		messages: new Map(),
		problems: [],
	};
	walk(parsed, "", result);

	return {
		locale,
		path,
		source,
		shapes: result.shapes,
		messages: result.messages,
		// Los problemas de dentro del árbol se prefijan con el fichero para que la salida diga dónde.
		problems: result.problems.map((problem) => ({
			scope: path,
			message: `${problem.scope}: ${problem.message}`,
		})),
	};
}

/**
 * Ficheros `.json` presentes en el directorio de catálogos.
 *
 * Sirve para la comprobación inversa: un catálogo en disco que **nadie declara** en
 * `SUPPORTED_LOCALES`. Es el resto de un idioma añadido a medias o retirado a medias, y sin esta
 * comprobación se quedaría ahí para siempre sin que nada lo cargue.
 */
export function catalogFilesOnDisk(root = "."): readonly string[] {
	const directory = join(root, LOCALES_DIR);
	if (!existsSync(directory)) {
		return [];
	}
	return [...readdirSync(directory)]
		.filter((entry) => entry.endsWith(".json"))
		.map((entry) => entry.slice(0, -".json".length))
		.sort();
}
