// Copyright (c) 2026 CodeLab614 · MIT · https://github.com/CodeLab614/forge614-design
import type { FillRule, StrokeLinecap, StrokeLinejoin } from "../geometry";

/** La pintura ya resuelta a valores concretos. Sus nombres son props de React en las dos plataformas. */
export interface ResolvedPaint {
	readonly fill: string;
	readonly stroke?: string;
	readonly strokeWidth?: number;
	readonly fillRule?: FillRule;
	readonly clipRule?: FillRule;
	readonly strokeLinecap?: StrokeLinecap;
	readonly strokeLinejoin?: StrokeLinejoin;
}

/** Una forma lista para dibujar. Misma discriminación que `IconShape`, con la pintura resuelta. */
export type ResolvedShape =
	| { readonly tag: "path"; readonly d: string; readonly paint: ResolvedPaint }
	| {
			readonly tag: "circle";
			readonly cx: string;
			readonly cy: string;
			readonly r: string;
			readonly paint: ResolvedPaint;
	  }
	| {
			readonly tag: "ellipse";
			readonly cx: string;
			readonly cy: string;
			readonly rx: string;
			readonly ry: string;
			readonly paint: ResolvedPaint;
	  }
	| {
			readonly tag: "rect";
			readonly x: string;
			readonly y: string;
			readonly width: string;
			readonly height: string;
			readonly rx?: string;
			readonly ry?: string;
			readonly paint: ResolvedPaint;
	  }
	| {
			readonly tag: "line";
			readonly x1: string;
			readonly y1: string;
			readonly x2: string;
			readonly y2: string;
			readonly paint: ResolvedPaint;
	  }
	| {
			readonly tag: "polyline";
			readonly points: string;
			readonly paint: ResolvedPaint;
	  }
	| {
			readonly tag: "polygon";
			readonly points: string;
			readonly paint: ResolvedPaint;
	  };

/**
 * Cómo participa el icono en el árbol accesible.
 *
 * Unión discriminada y no un `label?: string`, porque son dos comportamientos distintos y cada
 * plataforma los expresa con atributos diferentes: quien la consume tiene que tratar los dos casos.
 */
export type IconAccessibility =
	| { readonly kind: "decorative" }
	| { readonly kind: "labelled"; readonly label: string };

/** Todo lo que una fábrica necesita para dibujar, sin volver a decidir nada. */
export interface ResolvedIcon {
	readonly viewBox: string;
	readonly size: number;
	readonly shapes: readonly ResolvedShape[];
	readonly accessibility: IconAccessibility;
}
