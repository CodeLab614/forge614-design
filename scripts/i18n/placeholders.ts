/**
 * Igualdad de placeholders entre idiomas.
 *
 * ```
 * es   "Hola, {name}"
 * en   "Hello, {username}"     ✗   el código pasa `name` y el inglés se rompe
 * ```
 *
 * Es el fallo más silencioso de un sistema de traducción: el catálogo es válido, el árbol de
 * claves es idéntico, y el mensaje solo falla en un idioma y en tiempo de ejecución.
 *
 * ## Por qué se parsea y no se busca con una expresión regular
 *
 * Los argumentos de ICU no son `{algo}` a secas:
 *
 * ```
 * {name}                                        argumento simple
 * {count, plural, one {# día} other {# días}}   el argumento es `count`; `one` y `other` no lo son
 * {total, number, ::percent}                    argumento con formato
 * {when, date, long}
 * ```
 *
 * Una expresión regular contaría `one`, `other` y `percent` como placeholders, y no vería la
 * diferencia entre un plural bien escrito y uno mal anidado. Aquí se usa **el parser oficial**,
 * `@formatjs/icu-messageformat-parser`, que es el mismo que ejecuta la aplicación en runtime: si
 * él acepta el mensaje, la app también.
 *
 * Como efecto secundario, esto valida además que **cada mensaje es ICU sintácticamente correcto**.
 * Una llave sin cerrar se detecta con `bun run i18n:validate` antes de llegar a producción.
 */

import {
	type MessageFormatElement,
	parse,
	TYPE,
} from "@formatjs/icu-messageformat-parser";

import type { CatalogFile, Problem } from "./types.ts";

export type ArgumentsResult =
	| { readonly kind: "ok"; readonly names: ReadonlySet<string> }
	| { readonly kind: "error"; readonly detail: string };

/** Recorre el AST acumulando los nombres de argumento, incluidos los de dentro de un plural. */
function collect(
	elements: readonly MessageFormatElement[],
	into: Set<string>,
): void {
	for (const element of elements) {
		switch (element.type) {
			case TYPE.argument:
			case TYPE.number:
			case TYPE.date:
			case TYPE.time:
				into.add(element.value);
				break;

			case TYPE.select:
			case TYPE.plural:
				into.add(element.value);
				// Las ramas de un plural o un select son mensajes completos y pueden llevar sus propios
				// argumentos: `other {Quedan # de {total}}`.
				for (const option of Object.values(element.options)) {
					collect(option.value, into);
				}
				break;

			case TYPE.tag:
				collect(element.children, into);
				break;

			default:
				// `literal` y `pound` no aportan argumentos.
				break;
		}
	}
}

/** Los argumentos que interpola un mensaje, o el error de sintaxis que impide leerlo. */
export function messageArguments(pattern: string): ArgumentsResult {
	try {
		const names = new Set<string>();
		collect(parse(pattern), names);
		return { kind: "ok", names };
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error);
		return { kind: "error", detail };
	}
}

function describe(names: ReadonlySet<string>): string {
	return names.size === 0 ? "ninguno" : [...names].sort().join(", ");
}

/**
 * Comprueba que cada mensaje es ICU válido y que sus argumentos coinciden con los del canónico.
 *
 * Solo se comparan las claves que existen en los dos: las que faltan ya las denuncia la paridad, y
 * repetirlas aquí duplicaría el ruido de un mismo fallo.
 */
export function validatePlaceholders(
	canonical: CatalogFile,
	other: CatalogFile,
): readonly Problem[] {
	const problems: Problem[] = [];

	for (const [key, canonicalPattern] of [
		...canonical.messages.entries(),
	].sort()) {
		const otherPattern = other.messages.get(key);
		if (otherPattern === undefined) {
			continue;
		}

		const canonicalArguments = messageArguments(canonicalPattern);
		if (canonicalArguments.kind === "error") {
			problems.push({
				scope: canonical.path,
				message: `\`${key}\` no es un mensaje ICU válido: ${canonicalArguments.detail}`,
			});
			continue;
		}

		const otherArguments = messageArguments(otherPattern);
		if (otherArguments.kind === "error") {
			problems.push({
				scope: other.path,
				message: `\`${key}\` no es un mensaje ICU válido: ${otherArguments.detail}`,
			});
			continue;
		}

		const missing = [...canonicalArguments.names].filter(
			(name) => !otherArguments.names.has(name),
		);
		const extra = [...otherArguments.names].filter(
			(name) => !canonicalArguments.names.has(name),
		);

		if (missing.length > 0 || extra.length > 0) {
			problems.push({
				scope: other.path,
				message:
					`\`${key}\` no usa los mismos placeholders que \`${canonical.locale}\`: ` +
					`${canonical.locale} usa ${describe(canonicalArguments.names)} y ` +
					`${other.locale} usa ${describe(otherArguments.names)}`,
			});
		}
	}

	// Un mensaje que solo existe en la traducción también se valida sintácticamente: la paridad dirá
	// que sobra, pero si además está mal escrito conviene saberlo de una vez.
	for (const [key, pattern] of [...other.messages.entries()].sort()) {
		if (canonical.messages.has(key)) {
			continue;
		}
		const result = messageArguments(pattern);
		if (result.kind === "error") {
			problems.push({
				scope: other.path,
				message: `\`${key}\` no es un mensaje ICU válido: ${result.detail}`,
			});
		}
	}

	return problems;
}
