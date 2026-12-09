// Copyright (c) 2026 CodeLab614 · MIT · https://github.com/CodeLab614/forge614-design
/**
 * El núcleo de las fábricas de componentes, común a Web y a React Native.
 *
 * Lo único que cambia entre plataformas es cómo se dibuja un `ResolvedIcon` (`<path>` del navegador
 * frente a `<Path>` de `react-native-svg`); el resto —dar nombre al componente y elegir qué resolver
 * aplica cada variante— es idéntico. Por eso las fábricas se construyen aquí a partir de la función
 * que dibuja, que aporta cada `factory.tsx`.
 *
 * Es un módulo del núcleo compartido: no importa React ni ninguna primitiva de dibujo, así que el
 * elemento que produce cada plataforma entra como parámetro de tipo.
 */

import type {
	DuoToneIconProps,
	ExpandedOutlineIconProps,
	FillIconProps,
	OutlineIconProps,
} from "./contract";
import type {
	DuoToneIconSource,
	ExpandedOutlineIconSource,
	FillIconSource,
	StrokedOutlineIconSource,
} from "./geometry";
import {
	type IconColorDefaults,
	type ResolvedIcon,
	resolveDuoToneIcon,
	resolveFillIcon,
	resolveOutlineIcon,
} from "./resolve";

/** Un componente de icono, con nombre para las herramientas de desarrollo de React. */
export interface IconComponent<TProps, TElement> {
	(props: TProps): TElement;
	displayName?: string;
}

/** La fábrica de iconos de contorno: el tipo de la fuente decide las props del componente. */
export interface OutlineIconFactory<TElement> {
	(
		displayName: string,
		source: StrokedOutlineIconSource,
	): IconComponent<OutlineIconProps, TElement>;
	(
		displayName: string,
		source: ExpandedOutlineIconSource,
	): IconComponent<ExpandedOutlineIconProps, TElement>;
}

export interface IconFactories<TElement> {
	readonly createFillIcon: (
		displayName: string,
		source: FillIconSource,
	) => IconComponent<FillIconProps, TElement>;
	readonly createOutlineIcon: OutlineIconFactory<TElement>;
	/** Sirve a las dos variantes de dos colores: `DuoTone` y `DuoToneOutline` comparten contrato. */
	readonly createDuoToneIcon: (
		displayName: string,
		source: DuoToneIconSource,
	) => IconComponent<DuoToneIconProps, TElement>;
}

/**
 * Da nombre al componente que produce una fábrica.
 *
 * WHY: un componente devuelto por una función anónima aparece como `Anonymous` en las herramientas
 * de React, y una pantalla con veinte iconos se vuelve ilegible.
 */
function named<TProps, TElement>(
	displayName: string,
	component: IconComponent<TProps, TElement>,
): IconComponent<TProps, TElement> {
	component.displayName = displayName;
	return component;
}

/** Construye las tres fábricas de una plataforma a partir de la función que dibuja un icono. */
export function createIconFactories<TElement>(
	renderIcon: (icon: ResolvedIcon, props: object) => TElement,
	defaults?: IconColorDefaults,
): IconFactories<TElement> {
	function createFillIcon(
		displayName: string,
		source: FillIconSource,
	): IconComponent<FillIconProps, TElement> {
		return named(displayName, (props: FillIconProps) =>
			renderIcon(resolveFillIcon(source, props, defaults), props),
		);
	}

	function createOutlineIcon(
		displayName: string,
		source: StrokedOutlineIconSource,
	): IconComponent<OutlineIconProps, TElement>;
	function createOutlineIcon(
		displayName: string,
		source: ExpandedOutlineIconSource,
	): IconComponent<ExpandedOutlineIconProps, TElement>;
	function createOutlineIcon(
		displayName: string,
		source: StrokedOutlineIconSource | ExpandedOutlineIconSource,
	):
		| IconComponent<OutlineIconProps, TElement>
		| IconComponent<ExpandedOutlineIconProps, TElement> {
		return "strokeWidth" in source
			? named(displayName, (props: OutlineIconProps) =>
					renderIcon(resolveOutlineIcon(source, props, defaults), props),
				)
			: named(displayName, (props: ExpandedOutlineIconProps) =>
					renderIcon(resolveFillIcon(source, props, defaults), props),
				);
	}

	function createDuoToneIcon(
		displayName: string,
		source: DuoToneIconSource,
	): IconComponent<DuoToneIconProps, TElement> {
		return named(displayName, (props: DuoToneIconProps) =>
			renderIcon(resolveDuoToneIcon(source, props, defaults), props),
		);
	}

	return { createFillIcon, createOutlineIcon, createDuoToneIcon };
}
