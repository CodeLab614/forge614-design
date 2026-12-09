/**
 * Convención de claves y paridad entre catálogos.
 *
 * ## La invariante
 *
 * ```
 * árbol de claves de es   ===   árbol de claves de en
 * ```
 *
 * Sin excepciones y en los dos sentidos. Una feature con español y sin inglés no está a medias:
 * está incompleta, y la comprobación existe para que se note en el momento y no cuando alguien
 * cambie de idioma en producción.
 *
 * Que esta igualdad sea sostenible es consecuencia directa de haber elegido ICU: las categorías de
 * plural viven **dentro** del mensaje, así que un idioma con seis formas plurales sigue teniendo
 * exactamente las mismas claves que el español.
 */

import { KEY_CONVENTION, KEY_PATTERN } from "./constants.ts";
import type { CatalogFile, Problem } from "./types.ts";

/** ¿Respeta esta clave la convención del proyecto? */
export function isValidKey(key: string): boolean {
	return KEY_PATTERN.test(key);
}

/** Claves del catálogo canónico que no siguen la convención. */
export function validateKeyConvention(
	canonical: CatalogFile,
): readonly Problem[] {
	const problems: Problem[] = [];

	for (const key of [...canonical.messages.keys()].sort()) {
		if (!isValidKey(key)) {
			problems.push({
				scope: canonical.path,
				message: `la clave \`${key}\` no sigue la convención: ${KEY_CONVENTION}`,
			});
		}
	}

	return problems;
}

/**
 * Compara un catálogo con el canónico: claves que faltan, claves que sobran y formas que no
 * coinciden.
 *
 * Se comprueban las **dos** direcciones. Comprobar solo que la traducción tiene todo lo del
 * canónico dejaría pasar claves huérfanas: texto que nadie usa, que nadie mantiene y que sigue
 * apareciendo en cada revisión.
 */
export function validateParity(
	canonical: CatalogFile,
	other: CatalogFile,
): readonly Problem[] {
	const problems: Problem[] = [];

	for (const key of [...canonical.messages.keys()].sort()) {
		if (!other.messages.has(key)) {
			problems.push({
				scope: other.path,
				message: `falta la clave \`${key}\`, que \`${canonical.locale}\` sí tiene`,
			});
		}
	}

	for (const key of [...other.messages.keys()].sort()) {
		if (!canonical.messages.has(key)) {
			problems.push({
				scope: other.path,
				message: `tiene la clave \`${key}\`, que no existe en \`${canonical.locale}\``,
			});
		}
	}

	// La forma: una ruta que es hoja en un idioma y rama en otro. No lo detecta comparar hojas.
	for (const [path, shape] of [...canonical.shapes.entries()].sort()) {
		const otherShape = other.shapes.get(path);
		if (otherShape !== undefined && otherShape !== shape) {
			problems.push({
				scope: other.path,
				message: `\`${path}\` es ${otherShape === "string" ? "un texto" : "un objeto"} aquí y ${shape === "string" ? "un texto" : "un objeto"} en \`${canonical.locale}\``,
			});
		}
	}

	return problems;
}
