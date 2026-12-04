/**
 * Rutas y convenciones del sistema de i18n.
 *
 * WHY existe este fichero: `validate.ts` y `cli.ts` tienen que coincidir exactamente en dónde
 * están los catálogos y en qué forma tiene una clave válida. Un literal duplicado entre los dos
 * acabaría divergiendo, y el asistente aceptaría claves que el validador rechaza.
 */

import { join } from "node:path";

/** El package canónico de i18n, relativo a la raíz del repositorio. */
export const I18N_PACKAGE_DIR = join("packages", "i18n");

/** Donde viven los catálogos, uno por locale. */
export const LOCALES_DIR = join(I18N_PACKAGE_DIR, "locales");

/** El módulo que declara el contrato de locales. Es la fuente que `contract.ts` lee. */
export const LOCALE_CONTRACT_FILE = join(I18N_PACKAGE_DIR, "src", "locale.ts");

/** Ruta del catálogo de una locale. */
export function catalogPath(locale: string): string {
	return join(LOCALES_DIR, `${locale}.json`);
}

/**
 * La convención de claves: `dominio.sección.elemento`, con segmentos en `lowerCamelCase`.
 *
 * ```
 * auth.signIn.title        ✓
 * common.actions.save      ✓
 * errors.generic           ✓   dos segmentos bastan cuando el dominio ya lo dice todo
 *
 * Auth.SignIn.Title        ✗   los segmentos empiezan en minúscula
 * auth signIn title        ✗   el separador es el punto
 * Guardar                  ✗   una clave no es la frase traducida
 * ../auth.title            ✗
 * ```
 *
 * Entre dos y cuatro segmentos. El mínimo evita claves sueltas sin dominio; el máximo evita que
 * el árbol crezca hacia abajo hasta volverse imposible de recorrer.
 */
export const KEY_PATTERN = /^[a-z][a-zA-Z0-9]*(?:\.[a-z][a-zA-Z0-9]*){1,3}$/;

/** Enunciado de la convención, para los mensajes de error y el asistente. */
export const KEY_CONVENTION =
	"dominio.sección.elemento — entre 2 y 4 segmentos en lowerCamelCase, separados por puntos";

/**
 * Dónde se busca copy hardcodeado.
 *
 * En esta fase solo se escanea la web. `packages/ui/src` se añadirá cuando la Fase 3 incorpore
 * componentes propios al paquete.
 */
export const SCAN_ROOTS: readonly string[] = ["apps/web/src"];

/** Directorios que nunca se recorren. */
export const IGNORED_DIRECTORIES: ReadonlySet<string> = new Set([
	"node_modules",
	".next",
	".expo",
	".turbo",
	"dist",
	"build",
	"generated",
	".verify-next",
	".verify-dist",
	".verify-export",
	".verify-out",
]);

/**
 * El escape explícito.
 *
 * Se escribe en un comentario —de línea, de bloque o JSX— sobre el elemento o en su misma línea:
 *
 * ```
 * i18n-ignore: nombre de marca
 * ```
 *
 * **El motivo es obligatorio.** Un `i18n-ignore` a secas no silencia nada: sin explicación
 * escrita, nadie puede revisar después si la excepción sigue teniendo sentido.
 */
export const IGNORE_MARKER = "i18n-ignore";

/** Un marcador válido: el nombre, dos puntos y un motivo de al menos tres caracteres. */
export const IGNORE_PATTERN = /i18n-ignore:\s*(\S[^*\n]{2,})/;

/**
 * Cuántas líneas por encima del hallazgo se acepta el marcador.
 *
 * Dos: en JSX el comentario va en su propia línea justo encima del elemento, y a veces hay una
 * línea de atributos en medio. Más ventana convertiría un marcador en un permiso difuso sobre
 * todo lo que venga después.
 */
export const IGNORE_LOOKBEHIND = 2;
