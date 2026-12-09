/**
 * Del nombre que escribe una persona al nombre canónico del icono.
 *
 * ```
 * Users          →  Users         users
 * shopping bag   →  ShoppingBag   shopping-bag
 * shopping-bag   →  ShoppingBag   shopping-bag
 * arrowLeft      →  ArrowLeft     arrow-left
 * ```
 *
 * ## Por qué hay dos formas y no una
 *
 * El **PascalCase** es el nombre del componente (`ShoppingBagOutline`), y el **slug** es el nombre
 * del directorio en disco. Tienen que ser derivables el uno del otro sin ambigüedad, porque el
 * registro conceptual **es** el árbol de ficheros: leer `shopping-bag/` tiene que devolver
 * exactamente el nombre con el que se registró.
 *
 * ## Por qué el slug es lowercase y el nombre no se compara nunca con el sistema de ficheros
 *
 * macOS es insensible a mayúsculas y Linux no. Si la detección de duplicados dependiera de si el
 * sistema encuentra `Users/` al buscar `users/`, un icono que colisiona en un portátil entraría sin
 * problema en CI. El slug es la clave canónica y la comparación se hace **sobre él**, en memoria: el
 * resultado es el mismo en macOS, en Linux y en Windows.
 *
 * ## Qué se rechaza, y por qué
 *
 * Lo ambiguo. `ArrowUPLeft` podría ser `Arrow UP Left` o `Arrow U P Left`, y elegir por él produce
 * un nombre que no es el que quiso quien lo escribió. Un nombre que ya termina en `Fill`, `Outline`
 * o `DuoTone` produciría `UsersFillFill` o, peor, un `UsersFill` de variante `Outline`.
 */

import { ICON_VARIANTS } from "./contract.ts";

export type NameResult =
	| { readonly kind: "ok"; readonly name: string; readonly slug: string }
	| { readonly kind: "error"; readonly problem: string };

/** Solo letras, dígitos y los tres separadores que se admiten. */
const ACCEPTED_INPUT = /^[A-Za-z0-9 _-]+$/;

/** Un token de una sola palabra, todo en minúsculas o todo en mayúsculas: no hay nada que partir. */
const SINGLE_CASE = /^(?:[a-z0-9]+|[A-Z0-9]+)$/;

/** Dos mayúsculas seguidas dentro de un token mixto: no se puede saber dónde acaba la palabra. */
const CONSECUTIVE_CAPITALS = /[A-Z]{2}/;

const ALPHANUMERIC = /^[A-Za-z0-9]+$/;

function capitalize(word: string): string {
	return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** Parte un token mixto por sus mayúsculas: `arrowLeft` → `["arrow", "Left"]`. */
function splitCamelCase(token: string): readonly string[] {
	const words: string[] = [];
	let current = "";
	for (const character of token) {
		if (character >= "A" && character <= "Z" && current !== "") {
			words.push(current);
			current = character;
			continue;
		}
		current += character;
	}
	if (current !== "") {
		words.push(current);
	}
	return words;
}

/**
 * Normaliza un nombre conceptual.
 *
 * Nunca lanza: el fallo es un valor, porque quien llama —el CLI o el validador— tiene que decidir
 * cómo se lo cuenta a la persona.
 */
export function normalizeIconName(raw: string): NameResult {
	const input = raw.trim();

	if (input === "") {
		return { kind: "error", problem: "el nombre está vacío" };
	}
	if (!ACCEPTED_INPUT.test(input)) {
		return {
			kind: "error",
			problem: `"${raw}" tiene caracteres no admitidos: solo letras, dígitos, espacios, guiones y guiones bajos`,
		};
	}

	const tokens = input.split(/[\s_-]+/).filter((token) => token !== "");
	if (tokens.length === 0) {
		return { kind: "error", problem: `"${raw}" no contiene ninguna palabra` };
	}

	const words: string[] = [];
	for (const token of tokens) {
		if (!ALPHANUMERIC.test(token)) {
			return { kind: "error", problem: `"${token}" no es una palabra válida` };
		}
		if (SINGLE_CASE.test(token)) {
			words.push(capitalize(token));
			continue;
		}
		if (CONSECUTIVE_CAPITALS.test(token)) {
			return {
				kind: "error",
				problem:
					`"${token}" es ambiguo: lleva dos mayúsculas seguidas y no se puede saber dónde ` +
					"termina cada palabra. Sepáralas con espacios o con guiones",
			};
		}
		words.push(...splitCamelCase(token).map(capitalize));
	}

	const name = words.join("");
	if (!/^[A-Za-z]/.test(name)) {
		return { kind: "error", problem: `"${raw}" debe empezar por una letra` };
	}

	/*
	 * Gana el sufijo **más largo**, no el primero de la lista.
	 *
	 * `DuoToneOutline` termina en `Outline`, así que buscar por orden diría que un nombre acabado en
	 * «DuoToneOutline» termina en «Outline» y el mensaje mandaría a la variante equivocada.
	 */
	const suffix = ICON_VARIANTS.filter((variant) =>
		name.toLowerCase().endsWith(variant.toLowerCase()),
	).sort((a, b) => b.length - a.length)[0];
	if (suffix !== undefined) {
		return {
			kind: "error",
			problem:
				`"${name}" termina en "${suffix}", que es el nombre de una variante. ` +
				"La variante se elige aparte y se añade sola al nombre del componente",
		};
	}

	return {
		kind: "ok",
		name,
		slug: words.map((word) => word.toLowerCase()).join("-"),
	};
}

/**
 * El inverso: del slug en disco al nombre PascalCase.
 *
 * WHY existe: el árbol de ficheros es el registro, y leerlo tiene que devolver el mismo nombre con
 * el que se registró. Que las dos direcciones coincidan sobre todos los iconos del repositorio lo
 * comprueba `bun icons:validate`.
 */
export function nameFromSlug(slug: string): NameResult {
	if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(slug)) {
		return {
			kind: "error",
			problem: `"${slug}" no es un slug válido: se espera kebab-case en minúsculas`,
		};
	}
	const name = slug.split("-").map(capitalize).join("");
	return { kind: "ok", name, slug };
}
