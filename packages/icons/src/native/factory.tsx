// Copyright (c) 2026 CodeLab614 · MIT · https://github.com/CodeLab614/forge614-design
/**
 * Las fábricas de componentes **React Native**.
 *
 * La gemela de `../web/factory.tsx`: mismo contrato, misma decisión previa —la toma `resolve.ts`, que
 * es compartido— y la única diferencia real, que es dibujar con las primitivas de `react-native-svg`
 * en lugar de con los elementos SVG del navegador. Las fábricas en sí viven en `../factory-core.ts`.
 *
 * ## Accesibilidad
 *
 * Sin `label` el icono es decorativo: `accessible={false}` más
 * `importantForAccessibility="no-hide-descendants"` en Android y `accessibilityElementsHidden` en
 * iOS, que son los dos mecanismos que sacan un elemento del árbol accesible en cada plataforma. Con
 * etiqueta se anuncia como imagen. Ningún `<title>` del SVG fuente llega hasta aquí.
 */

import type { ReactElement } from "react";
import {
	Circle,
	Ellipse,
	Line,
	Path,
	Polygon,
	Polyline,
	Rect,
	Svg,
	type SvgProps,
} from "react-native-svg";

import {
	type IconComponent as CoreIconComponent,
	createIconFactories,
} from "../factory-core";
import {
	type IconAccessibility,
	type ResolvedIcon,
	type ResolvedShape,
	shapeKey,
} from "../resolve";

/** Un componente de icono, con nombre para las herramientas de desarrollo de React. */
export type IconComponent<TProps> = CoreIconComponent<TProps, ReactElement>;

/** Los atributos accesibles que se aplican al `<Svg>` raíz. */
type AccessibilityAttributes = Pick<
	SvgProps,
	| "accessible"
	| "accessibilityRole"
	| "accessibilityLabel"
	| "accessibilityElementsHidden"
	| "importantForAccessibility"
>;

function accessibilityAttributes(
	accessibility: IconAccessibility,
): AccessibilityAttributes {
	if (accessibility.kind === "decorative") {
		return {
			accessible: false,
			accessibilityElementsHidden: true,
			importantForAccessibility: "no-hide-descendants",
		};
	}
	return {
		accessible: true,
		accessibilityRole: "image",
		accessibilityLabel: accessibility.label,
	};
}

function renderShape(shape: ResolvedShape): ReactElement {
	const key = shapeKey(shape);
	switch (shape.tag) {
		case "path":
			return <Path key={key} d={shape.d} {...shape.paint} />;
		case "circle":
			return (
				<Circle
					key={key}
					cx={shape.cx}
					cy={shape.cy}
					r={shape.r}
					{...shape.paint}
				/>
			);
		case "ellipse":
			return (
				<Ellipse
					key={key}
					cx={shape.cx}
					cy={shape.cy}
					rx={shape.rx}
					ry={shape.ry}
					{...shape.paint}
				/>
			);
		case "rect":
			return (
				<Rect
					key={key}
					x={shape.x}
					y={shape.y}
					width={shape.width}
					height={shape.height}
					rx={shape.rx}
					ry={shape.ry}
					{...shape.paint}
				/>
			);
		case "line":
			return (
				<Line
					key={key}
					x1={shape.x1}
					y1={shape.y1}
					x2={shape.x2}
					y2={shape.y2}
					{...shape.paint}
				/>
			);
		case "polyline":
			return <Polyline key={key} points={shape.points} {...shape.paint} />;
		case "polygon":
			return <Polygon key={key} points={shape.points} {...shape.paint} />;
	}
}

function renderIcon(icon: ResolvedIcon): ReactElement {
	return (
		<Svg
			viewBox={icon.viewBox}
			width={icon.size}
			height={icon.size}
			{...accessibilityAttributes(icon.accessibility)}
		>
			{icon.shapes.map(renderShape)}
		</Svg>
	);
}

export const { createFillIcon, createOutlineIcon, createDuoToneIcon } =
	createIconFactories(renderIcon);
