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
 * del directorio en disco. Por regla general se derivan entre sí. Si el nombre contiene mayúsculas
 * seguidas, se indica el slug explícitamente y `meta.json` conserva el nombre exacto.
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
 * Los nombres que ya terminan en una variante producirían `UsersFillFill` o, peor, un `UsersFill`
 * de variante `Outline`.
 */

import { BRAND_VARIANTS, ICON_VARIANTS } from "./contract.ts";

export type NameResult =
	| { readonly kind: "ok"; readonly name: string; readonly slug?: string }
	| { readonly kind: "error"; readonly problem: string };

/** Solo letras, dígitos y los tres separadores que se admiten. */
const ACCEPTED_INPUT = /^[A-Za-z0-9 _-]+$/;

/** Un token de una sola palabra, todo en minúsculas o todo en mayúsculas: no hay nada que partir. */
const SINGLE_CASE = /^(?:[a-z0-9]+|[A-Z0-9]+)$/;

/** Dos mayúsculas seguidas dentro de un token mixto: el slug debe indicarse explícitamente. */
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
	let requiresExplicitSlug = false;
	for (const token of tokens) {
		if (!ALPHANUMERIC.test(token)) {
			return { kind: "error", problem: `"${token}" no es una palabra válida` };
		}
		if (SINGLE_CASE.test(token)) {
			words.push(capitalize(token));
			continue;
		}
		if (CONSECUTIVE_CAPITALS.test(token)) {
			words.push(token.charAt(0).toUpperCase() + token.slice(1));
			requiresExplicitSlug = true;
			continue;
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
	const suffix = [...ICON_VARIANTS, ...BRAND_VARIANTS]
		.filter((variant) => name.toLowerCase().endsWith(variant.toLowerCase()))
		.sort((a, b) => b.length - a.length)[0];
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
		...(requiresExplicitSlug
			? {}
			: { slug: words.map((word) => word.toLowerCase()).join("-") }),
	};
}

/**
 * El nombre convencional derivado del slug en disco cuando no se conserva un nombre en meta.json.
 *
 * WHY existe: el slug permite derivar el nombre de las grafías convencionales; meta.json conserva
 * las grafías que no se pueden recuperar, como `PostgreSQL` desde `postgresql`.
 */
export function nameFromSlug(slug: string): NameResult {
	if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
		return {
			kind: "error",
			problem: `"${slug}" no es un slug válido: se espera kebab-case en minúsculas`,
		};
	}
	const name = slug.split("-").map(capitalize).join("");
	return { kind: "ok", name, slug };
}
