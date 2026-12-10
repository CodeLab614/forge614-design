// Copyright (c) 2026 CodeLab614 · MIT · https://github.com/CodeLab614/forge614-design
/**
 * El modelo de geometría normalizada de un icono.
 *
 * ## Qué es y por qué existe
 *
 * Un icono registrado deja de ser texto SVG y pasa a ser **este dato**: una caja de coordenadas y
 * una lista plana de formas, cada una con su geometría y con la **ranura de color** de la que sale
 * su pintura. No hay grupos, no hay herencia de atributos y no hay cadenas de estilo: la herencia se
 * resuelve al registrar, una sola vez, y lo que queda es plano.
 *
 * Esa es la propiedad que hace posible tener una implementación Web y una React Native sin duplicar
 * nada más que las dos fábricas: las dos leen exactamente el mismo dato, y ninguna vuelve a
 * interpretar un SVG en tiempo de ejecución.
 *
 * ## Por qué una ranura de color y no el color
 *
 * Porque el color es una **prop**. La geometría dice *"esta forma se pinta con el color primario"*;
 * qué color sea eso lo decide quien usa el componente, y el valor por defecto viaja aparte, en la
 * fuente del icono. Guardar el color dentro de la forma obligaría a sustituir cadenas en tiempo de
 * render, que es justo lo que este modelo existe para evitar.
 *
 * ## Por qué unión discriminada y no un mapa de atributos
 *
 * Un `Record<string, string>` de atributos obliga a las fábricas a confiar en que las claves son las
 * correctas para cada etiqueta, y `react-native-svg` no acepta las mismas props en `<Path>` que en
 * `<Rect>`. Con una unión por `tag`, el compilador comprueba en cada rama que solo se pasa lo que
 * esa forma admite.
 */

/**
 * De qué color se pinta una superficie de la forma.
 *
 * `none` significa *no se pinta*, no *transparente por defecto*: una forma sin relleno en un icono
 * `Outline` no debe recibir ningún `fill`.
 */
export type ColorSlot = "none" | "primary" | "secondary";

export type FillRule = "nonzero" | "evenodd";
export type StrokeLinecap = "butt" | "round" | "square";
export type StrokeLinejoin = "miter" | "round" | "bevel";

/**
 * Cómo se pinta una forma.
 *
 * Solo lleva lo que sobrevive a la normalización: dos ranuras de color y los atributos de
 * presentación que no son color. Ni opacidad ni grosor de trazo: el grosor es uniforme por icono, así que
 * vive en su fuente y no en cada forma.
 */
export interface IconPaint {
	readonly fill: ColorSlot;
	readonly stroke: ColorSlot;
	readonly fillRule?: FillRule;
	readonly clipRule?: FillRule;
	readonly strokeLinecap?: StrokeLinecap;
	readonly strokeLinejoin?: StrokeLinejoin;
}

/** Una forma dibujable, ya sin herencia y con su pintura resuelta a ranuras. */
export type IconShape =
	| { readonly tag: "path"; readonly d: string; readonly paint: IconPaint }
	| {
			readonly tag: "circle";
			readonly cx: string;
			readonly cy: string;
			readonly r: string;
			readonly paint: IconPaint;
	  }
	| {
			readonly tag: "ellipse";
			readonly cx: string;
			readonly cy: string;
			readonly rx: string;
			readonly ry: string;
			readonly paint: IconPaint;
	  }
	| {
			readonly tag: "rect";
			readonly x: string;
			readonly y: string;
			readonly width: string;
			readonly height: string;
			readonly rx?: string;
			readonly ry?: string;
			readonly paint: IconPaint;
	  }
	| {
			readonly tag: "line";
			readonly x1: string;
			readonly y1: string;
			readonly x2: string;
			readonly y2: string;
			readonly paint: IconPaint;
	  }
	| {
			readonly tag: "polyline";
			readonly points: string;
			readonly paint: IconPaint;
	  }
	| {
			readonly tag: "polygon";
			readonly points: string;
			readonly paint: IconPaint;
	  };

/** Las etiquetas admitidas, en el orden en que se documentan. */
export const ICON_SHAPE_TAGS = [
	"path",
	"circle",
	"ellipse",
	"rect",
	"line",
	"polyline",
	"polygon",
] as const;

export type IconShapeTag = (typeof ICON_SHAPE_TAGS)[number];

/**
 * La geometría de un icono: su caja de coordenadas y sus formas.
 *
 * WHY se conserva el `viewBox` del SVG original y no se reescala nada: reescalar cambiaría el dibujo
 * y, sobre todo, es innecesario — el `viewBox` es precisamente el mecanismo que desacopla las
 * coordenadas internas del tamaño pintado. Un icono exportado a `512×512` se dibuja a `24` sin tocar
 * un solo número de su geometría.
 */
export interface IconGeometry {
	readonly viewBox: string;
	readonly shapes: readonly IconShape[];
}

/** Lo que un icono `Fill` necesita para dibujarse: geometría y el color con el que nació. */
export interface FillIconSource {
	readonly geometry: IconGeometry;
	readonly color: string;
}

/** Un `Outline` dibujado con stroke conserva el grosor de trazo de su SVG fuente. */
export interface StrokedOutlineIconSource {
	readonly geometry: IconGeometry;
	readonly color: string;
	readonly strokeWidth: number;
}

/** Nombre histórico del source de Outline de trazo, mantenido para los iconos ya generados. */
export type OutlineIconSource = StrokedOutlineIconSource;

/** Un `Outline` expandido es geometría de relleno y no tiene ningún grosor de trazo. */
export interface ExpandedOutlineIconSource {
	readonly geometry: IconGeometry;
	readonly color: string;
}

/** Un icono `DuoTone` conserva sus **dos** colores reales. */
export interface DuoToneIconSource {
	readonly geometry: IconGeometry;
	readonly primaryColor: string;
	readonly secondaryColor: string;
}

/** Forma de un logotipo de marca: su relleno hexadecimal es fijo. */
export type ColorIconShape = IconShape extends infer Shape
	? Shape extends { readonly paint: IconPaint }
		? Omit<Shape, "paint"> & {
				readonly fill: `#${string}` | { readonly gradient: string };
				readonly opacity?: number;
			}
		: never
	: never;

export interface ColorGradientStop {
	readonly offset: string;
	readonly color: `#${string}`;
	readonly opacity?: number;
}

export type ColorGradient =
	| {
			readonly id: string;
			readonly type: "linear";
			readonly units: "objectBoundingBox" | "userSpaceOnUse";
			readonly x1?: string;
			readonly y1?: string;
			readonly x2?: string;
			readonly y2?: string;
			readonly transform?: string;
			readonly stops: readonly ColorGradientStop[];
	  }
	| {
			readonly id: string;
			readonly type: "radial";
			readonly units: "objectBoundingBox" | "userSpaceOnUse";
			readonly cx?: string;
			readonly cy?: string;
			readonly r?: string;
			readonly fx?: string;
			readonly fy?: string;
			readonly transform?: string;
			readonly stops: readonly ColorGradientStop[];
	  };

/** Fuente de una variante de marca a color. */
export interface ColorIconSource {
	readonly geometry: {
		readonly viewBox: string;
		readonly shapes: readonly ColorIconShape[];
		readonly gradients?: readonly ColorGradient[];
	};
}

/*
 * `DuoToneOutline` no tiene fuente propia: usa `DuoToneIconSource`. Las dos variantes guardan lo
 * mismo —geometría y dos colores— y solo se diferencian en qué dibujo es.
 */
