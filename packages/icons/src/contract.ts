// Copyright (c) 2026 CodeLab614 · MIT · https://github.com/CodeLab614/forge614-design
/**
 * El contrato público de `@forge614-design/icons`: qué props acepta cada variante.
 *
 * ## Un contrato por variante, no uno solo para todas
 *
 * `Fill` no tiene trazo, así que no acepta `strokeWidth`. `DuoTone` tiene dos colores con controles
 * independientes: `color` y `secondaryColor`. Un contrato único admitiría `strokeWidth` en cualquier
 * variante y el compilador no podría avisar cuando esa prop no tiene efecto.
 *
 * Lo que sí es común —y es lo que hace que aprender un icono sirva para los doscientos— es el
 * vocabulario: `size` y `label` significan lo mismo en las cuatro, y el color se llama
 * `color` siempre que hay uno solo.
 *
 * ## Qué NO está aquí, a propósito
 *
 * - **`className` y props SVG.** Solo se aceptan en Web; React Native conserva sus props propias.
 * - **Props nativas heredadas de cualquier clase**, por el mismo motivo. No hay index signature
 *   abierta ni `Record<string, unknown>`: lo que no está aquí, no se acepta.
 * - **`opacity` y `secondaryOpacity`.** `DuoTone` son dos colores reales. La opacidad produce un
 *   gris del color primario sobre el fondo, no un segundo color, y deja de funcionar en cuanto el
 *   fondo cambia.
 * - **`decorative`.** Es redundante: un icono sin `label` **es** decorativo. Dos
 *   maneras de decir lo mismo permiten el estado contradictorio
 *   `decorative label="Usuarios"`, que alguien tendría que resolver de forma
 *   arbitraria.
 */

/**
 * Las cuatro variantes oficiales, en su orden canónico.
 *
 * Se leen en dos ejes: **cuántos colores** y **qué aspecto tiene el dibujo**.
 *
 * ```
 *            un color        dos colores
 * macizo     Fill            DuoTone
 * de línea   Outline         DuoToneOutline
 * ```
 *
 * ## El segundo eje es el **aspecto**, no la técnica
 *
 * Un icono de línea no tiene por qué estar dibujado con `stroke`: la mayoría de los sets exportan
 * el contorno ya convertido en formas rellenas, y ese SVG no lleva un solo trazo. Por eso
 * `DuoToneOutline` no exige trazo — exigirlo lo dejaba sin aceptar ni un icono de un set real, que
 * es como se descubrió.
 *
 * Lo que la variante declara es **qué dibujo es este**: `ListDuoTone` y `ListDuoToneOutline` son la
 * misma idea dibujada dos veces, macizo uno y de línea el otro, y quien registra sabe cuál tiene
 * delante. `Outline` sí sigue exigiendo trazo, porque su contrato publica `strokeWidth` y sin trazo
 * esa prop no haría nada.
 *
 * WHY `DuoTone` no se llama `DuoToneFill` por simetría: ya significa algo concreto y documentado,
 * y `DuoToneOutline` dice por sí solo en qué se diferencia. Renombrar una superficie pública cuesta
 * una migración, y una tabla más cuadrada no la paga.
 */
export const ICON_VARIANTS = [
	"Fill",
	"Outline",
	"DuoTone",
	"DuoToneOutline",
] as const;

export type IconVariant = (typeof ICON_VARIANTS)[number];

/** Variantes de los logotipos de marca disponibles en este bloque. */
export const BRAND_VARIANTS = ["Mono", "Color"] as const;
export type BrandVariant = (typeof BRAND_VARIANTS)[number];
export type AnyIconVariant = IconVariant | BrandVariant;

export function isBrandVariant(value: string): value is BrandVariant {
	return (BRAND_VARIANTS as readonly string[]).includes(value);
}

/** Una marca a color conserva sus colores originales y no admite una prop `color`. */
export type ColorIconProps = BaseIconProps;

/**
 * Lo que toda variante comparte.
 *
 * `size` es un número de puntos y se aplica a **ancho y alto**: los iconos son cuadrados por
 * contrato, y un icono que no lo sea deformaría cualquier fila en la que se ponga junto a otros.
 *
 * `label` es la única puerta al árbol accesible. Sin ella el icono es **decorativo**:
 * los lectores de pantalla lo ignoran, y ni el `<title>` ni el `<desc>` que trajera el SVG fuente lo
 * cambian, porque no llegan al artefacto generado.
 */
export interface BaseIconProps {
	readonly size?: number;
	readonly label?: string;
}

/**
 * `Fill` — relleno macizo, un solo color.
 *
 * Sin `strokeWidth`: no hay trazo que engrosar.
 */
export interface FillIconProps extends BaseIconProps {
	/** Por defecto, `currentColor` en web y el color del SVG en nativo. */
	readonly color?: string;
}

/**
 * `Outline` — trazo, un solo color.
 *
 * `strokeWidth` conserva por defecto el grosor del SVG fuente. No se inventa un `1.5` cuando el
 * original dice otra cosa: dos iconos con grosores distintos en el mismo sitio se ven mal, y quien
 * los registró ya tomó esa decisión al dibujarlos.
 */
export interface OutlineIconProps extends BaseIconProps {
	/** Por defecto, `currentColor` en web y el color del SVG en nativo. */
	readonly color?: string;
	/** Por defecto, el `stroke-width` del SVG fuente. */
	readonly strokeWidth?: number;
}

/** `Outline` de línea expandida: comparte props con `Fill`, porque no existe un trazo ajustable. */
export type ExpandedOutlineIconProps = FillIconProps;

/**
 * `DuoTone` — **dos colores reales**.
 *
 * Cuál es el primario y cuál el secundario lo decide una regla determinista del pipeline: el
 * primario es el tono más oscuro y el secundario el más claro, según su luminancia relativa.
 */
export interface DuoToneIconProps extends BaseIconProps {
	/** Color principal; por defecto, `currentColor` en web y el color del SVG en nativo. */
	readonly color?: string;
	/** Por defecto, el color secundario CSS en web y el segundo color del SVG en nativo. */
	readonly secondaryColor?: string;
}

/**
 * `DuoToneOutline` **comparte contrato con `DuoTone`**: los dos son dos colores reales.
 *
 * No hay un `DuoToneOutlineIconProps` propio porque no habría nada distinto que declarar, y dos
 * nombres para una misma forma es lo que hace que un día signifiquen cosas distintas. Lo que separa
 * las dos variantes es **el dibujo**, no lo que se le puede pasar.
 */

/** Tamaño por defecto, en puntos. */
export const DEFAULT_ICON_SIZE = 24;
