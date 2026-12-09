/**
 * Escritura atómica de los catálogos.
 *
 * ## El fallo que este módulo existe para impedir
 *
 * ```
 * es.json   ✓ escrito
 * en.json   ✗ falla
 * ```
 *
 * Ese estado —español nuevo, inglés viejo— es exactamente lo que la regla de paridad prohíbe, y es
 * el que produce una verificación de CI fallida. Por eso una alta es una
 * **transacción**: o entran todos los idiomas, o no entra ninguno.
 *
 * ```
 * recopilar  →  validar  →  planificar  →  snapshot  →  aplicar  →  revalidar  →  éxito
 *                                              ↑                        │
 *                                              └────── rollback ────────┘
 * ```
 *
 * El snapshot es el contenido **exacto** de cada fichero antes de tocarlo, y la restauración lo
 * vuelve a escribir byte a byte. Nunca se usa Git, porque una restauración de Git podría arrastrar
 * cambios ajenos sin commitear.
 *
 * ## Formato de salida
 *
 * `JSON.stringify(objeto, null, 2)` más un salto de línea final. Se comprobó que los catálogos
 * actuales ya están exactamente en esa forma, así que una alta produce un diff de las líneas que
 * añade y de ninguna más.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isRecord } from "../probes/records.ts";
import { readCatalog } from "./catalogs.ts";
import { catalogPath } from "./constants.ts";
import { validateKeyConvention, validateParity } from "./keys.ts";
import { messageArguments, validatePlaceholders } from "./placeholders.ts";
import type { CatalogFile, Problem } from "./types.ts";

/** Un fichero que va a cambiar, con su contenido antes y después. */
export interface CatalogMutation {
	readonly locale: string;
	/** Ruta relativa a la raíz del repositorio. */
	readonly path: string;
	readonly before: string;
	readonly after: string;
}

export type PlanResult =
	| { readonly kind: "ok"; readonly mutations: readonly CatalogMutation[] }
	| { readonly kind: "error"; readonly problems: readonly Problem[] };

/**
 * Devuelve una copia del objeto con la entrada puesta.
 *
 * Si las claves del objeto ya estaban en orden alfabético, la nueva entra **en su sitio**; si no
 * lo estaban, se añade al final. Así una alta nunca reordena un fichero: el diff son las líneas
 * que añade y nada más.
 */
function withEntry(
	parent: Readonly<Record<string, unknown>>,
	name: string,
	value: unknown,
): Record<string, unknown> {
	const keys = Object.keys(parent);

	if (Object.hasOwn(parent, name)) {
		const replaced: Record<string, unknown> = {};
		for (const key of keys) {
			replaced[key] = key === name ? value : parent[key];
		}
		return replaced;
	}

	const alreadySorted = keys.every(
		(key, index) => index === 0 || (keys[index - 1] ?? "") <= key,
	);
	if (!alreadySorted) {
		return { ...parent, [name]: value };
	}

	const inserted: Record<string, unknown> = {};
	let done = false;
	for (const key of keys) {
		if (!done && name < key) {
			inserted[name] = value;
			done = true;
		}
		inserted[key] = parent[key];
	}
	if (!done) {
		inserted[name] = value;
	}
	return inserted;
}

type SetResult =
	| { readonly kind: "ok"; readonly value: Record<string, unknown> }
	| { readonly kind: "error"; readonly message: string };

/** Coloca `value` en la ruta indicada, creando las ramas que falten. */
function setPath(
	node: Readonly<Record<string, unknown>>,
	segments: readonly string[],
	value: string,
	traversed: readonly string[],
): SetResult {
	const [head, ...rest] = segments;
	if (head === undefined) {
		return { kind: "error", message: "la clave está vacía" };
	}

	if (rest.length === 0) {
		const existing = node[head];
		if (existing !== undefined && !(typeof existing === "string")) {
			return {
				kind: "error",
				message: `\`${[...traversed, head].join(".")}\` ya es un grupo de claves: no puede ser además un texto`,
			};
		}
		return { kind: "ok", value: withEntry(node, head, value) };
	}

	const child = node[head];
	if (child !== undefined && !isRecord(child)) {
		return {
			kind: "error",
			message: `\`${[...traversed, head].join(".")}\` ya es un texto: no puede contener claves debajo`,
		};
	}

	const nested = setPath(child ?? {}, rest, value, [...traversed, head]);
	if (nested.kind === "error") {
		return nested;
	}
	return { kind: "ok", value: withEntry(node, head, nested.value) };
}

/** La forma canónica de un catálogo en disco. */
export function serializeCatalog(value: unknown): string {
	return `${JSON.stringify(value, null, 2)}\n`;
}

/** El texto actual de una clave en una locale, si existe. */
export function currentValue(
	catalog: CatalogFile,
	key: string,
): string | undefined {
	return catalog.messages.get(key);
}

/**
 * Calcula la escritura de una clave en todos los idiomas.
 *
 * No toca disco: devuelve el contenido resultante para que quien llama pueda enseñarlo
 * (`--dry-run`) o aplicarlo.
 */
export function planKeyWrite(
	key: string,
	values: ReadonlyMap<string, string>,
	catalogs: ReadonlyMap<string, CatalogFile>,
): PlanResult {
	const problems: Problem[] = [];
	const mutations: CatalogMutation[] = [];
	const segments = key.split(".");

	for (const [locale, catalog] of catalogs) {
		const value = values.get(locale);
		if (value === undefined) {
			problems.push({
				scope: catalog.path,
				message: `falta la traducción para \`${locale}\`: una clave entra en todos los idiomas o en ninguno`,
			});
			continue;
		}

		let parsed: unknown;
		try {
			parsed = JSON.parse(catalog.source);
		} catch (error) {
			const detail = error instanceof Error ? error.message : String(error);
			problems.push({
				scope: catalog.path,
				message: `no es JSON válido: ${detail}`,
			});
			continue;
		}

		if (!isRecord(parsed)) {
			problems.push({
				scope: catalog.path,
				message: "la raíz del catálogo no es un objeto",
			});
			continue;
		}

		const updated = setPath(parsed, segments, value, []);
		if (updated.kind === "error") {
			problems.push({ scope: catalog.path, message: updated.message });
			continue;
		}

		mutations.push({
			locale,
			path: catalog.path,
			before: catalog.source,
			after: serializeCatalog(updated.value),
		});
	}

	if (problems.length > 0) {
		return { kind: "error", problems };
	}
	return { kind: "ok", mutations };
}

/**
 * Comprueba una alta **antes** de tocar nada.
 *
 * Los placeholders son la comprobación que más veces salva: si el español interpola `{name}` y el
 * inglés no, el mensaje solo falla en inglés y solo en ejecución.
 */
export function validateProposedValues(
	values: ReadonlyMap<string, string>,
): readonly Problem[] {
	const problems: Problem[] = [];
	const argumentsByLocale = new Map<string, ReadonlySet<string>>();

	for (const [locale, value] of values) {
		if (value.trim() === "") {
			problems.push({ scope: locale, message: "la traducción está vacía" });
			continue;
		}
		const parsed = messageArguments(value);
		if (parsed.kind === "error") {
			problems.push({
				scope: locale,
				message: `no es un mensaje ICU válido: ${parsed.detail}`,
			});
			continue;
		}
		argumentsByLocale.set(locale, parsed.names);
	}

	const entries = [...argumentsByLocale.entries()];
	const reference = entries[0];
	if (reference !== undefined) {
		const [referenceLocale, referenceArguments] = reference;
		for (const [locale, names] of entries.slice(1)) {
			const missing = [...referenceArguments].filter(
				(name) => !names.has(name),
			);
			const extra = [...names].filter((name) => !referenceArguments.has(name));
			if (missing.length > 0 || extra.length > 0) {
				problems.push({
					scope: locale,
					message:
						"las dos traducciones deben utilizar los mismos placeholders: " +
						`${referenceLocale} usa ${[...referenceArguments].sort().join(", ") || "ninguno"} y ` +
						`${locale} usa ${[...names].sort().join(", ") || "ninguno"}`,
				});
			}
		}
	}

	return problems;
}

export type ApplyResult =
	| { readonly kind: "ok" }
	| {
			readonly kind: "error";
			readonly problems: readonly Problem[];
			/** ¿Quedó el árbol como estaba? */
			readonly restored: boolean;
	  };

/** Restaura los ficheros ya escritos a su contenido exacto anterior. */
function restore(applied: readonly CatalogMutation[]): boolean {
	let complete = true;
	// En orden inverso: si dos mutaciones tocaran el mismo fichero, gana el snapshot más antiguo.
	for (const mutation of [...applied].reverse()) {
		try {
			writeFileSync(mutation.path, mutation.before, "utf8");
		} catch {
			// No se rinde en el primer fichero irrecuperable: los demás sí pueden volver.
			complete = false;
		}
	}
	return complete;
}

/**
 * Escribe las mutaciones y revalida.
 *
 * Si algo falla —una escritura o la revalidación— se restaura **todo** lo escrito. La
 * revalidación se hace sobre los catálogos releídos de disco, no sobre lo que creemos haber
 * escrito: es la única forma de que compruebe algo real.
 *
 * No incluye el escaneo de copy hardcodeado a propósito: eso no depende de esta operación, y
 * hacerlo depender significaría que un literal olvidado en otro fichero impidiera registrar una
 * traducción — justo lo contrario de lo que se quiere.
 */
export function applyMutations(
	mutations: readonly CatalogMutation[],
	locales: readonly string[],
	defaultLocale: string,
	root = ".",
): ApplyResult {
	const applied: CatalogMutation[] = [];

	for (const mutation of mutations) {
		try {
			// Se relee justo antes de escribir: si el fichero cambió desde que se planificó, el snapshot
			// ya no sería fiel y la restauración destruiría ese cambio ajeno.
			const onDisk = readFileSync(join(root, mutation.path), "utf8");
			if (onDisk !== mutation.before) {
				restore(applied);
				return {
					kind: "error",
					problems: [
						{
							scope: mutation.path,
							message:
								"cambió mientras se preparaba la operación: no se ha escrito nada",
						},
					],
					restored: true,
				};
			}
			writeFileSync(join(root, mutation.path), mutation.after, "utf8");
			applied.push({ ...mutation, path: join(root, mutation.path) });
		} catch (error) {
			const detail = error instanceof Error ? error.message : String(error);
			const restored = restore(applied);
			return {
				kind: "error",
				problems: [
					{ scope: mutation.path, message: `no se pudo escribir: ${detail}` },
				],
				restored,
			};
		}
	}

	const problems = revalidateCatalogs(locales, defaultLocale, root);
	if (problems.length > 0) {
		const restored = restore(applied);
		return { kind: "error", problems, restored };
	}

	return { kind: "ok" };
}

/** Relee los catálogos de disco y comprueba convención, paridad y placeholders. */
export function revalidateCatalogs(
	locales: readonly string[],
	defaultLocale: string,
	root = ".",
): readonly Problem[] {
	const problems: Problem[] = [];
	const catalogs = new Map<string, CatalogFile>();

	for (const locale of locales) {
		const catalog = readCatalog(locale, root);
		catalogs.set(locale, catalog);
		problems.push(...catalog.problems);
	}

	const canonical = catalogs.get(defaultLocale);
	if (canonical === undefined) {
		return problems.concat({
			scope: catalogPath(defaultLocale),
			message: "no se pudo releer el catálogo canónico",
		});
	}

	problems.push(...validateKeyConvention(canonical));

	for (const [locale, catalog] of catalogs) {
		if (locale === defaultLocale) {
			continue;
		}
		problems.push(...validateParity(canonical, catalog));
		problems.push(...validatePlaceholders(canonical, catalog));
	}

	return problems;
}
