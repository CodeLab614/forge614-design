/**
 * Tipos compartidos del tooling de i18n.
 *
 * Los mismos que usan el resto de validadores del repositorio: un problema es un `scope` —dónde
 * está— y un `message` —qué pasa—, para que las verificaciones de CI den contexto uniforme, venga
 * de donde venga.
 */

export interface Problem {
	/** Dónde está el problema: una ruta, una clave, un identificador. */
	readonly scope: string;
	/** Qué está mal, en una frase. */
	readonly message: string;
}

/** El contrato de locales, leído del código del package en lugar de duplicado aquí. */
export interface LocaleContract {
	readonly supported: readonly string[];
	readonly defaultLocale: string;
}

/** Qué es cada nodo del árbol de un catálogo. La paridad compara también esto. */
export type NodeShape = "string" | "object";

/** Un catálogo ya leído y aplanado. */
export interface CatalogFile {
	readonly locale: string;
	/** Ruta relativa a la raíz del repositorio. */
	readonly path: string;
	/** Contenido crudo, tal cual está en disco. Lo usa `mutations.ts` para el rollback. */
	readonly source: string;
	/** `ruta → forma`, para toda ruta del árbol, hojas y ramas. */
	readonly shapes: ReadonlyMap<string, NodeShape>;
	/** `ruta → texto`, solo las hojas. */
	readonly messages: ReadonlyMap<string, string>;
	readonly problems: readonly Problem[];
}

/** Un literal user-facing encontrado en el código. */
export interface HardcodedHit {
	/** Ruta relativa a la raíz del repositorio. */
	readonly file: string;
	/** Línea 1-indexada. */
	readonly line: number;
	/** Qué detector lo encontró. */
	readonly kind: string;
	/** El texto, recortado para que quepa en una línea de salida. */
	readonly text: string;
}
