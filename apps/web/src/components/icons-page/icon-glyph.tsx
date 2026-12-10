"use client";

import type { AnyIconVariant } from "@forge614-design/icons";
import type {
	ColorIconSource,
	DuoToneIconSource,
	ExpandedOutlineIconSource,
	FillIconSource,
	StrokedOutlineIconSource,
} from "@forge614-design/icons/web-factory";
import {
	createColorIcon,
	createDuoToneIcon,
	createFillIcon,
	createOutlineIcon,
} from "@forge614-design/icons/web-factory";
import type { SVGProps } from "react";
import { useMemo } from "react";

export type IconGlyphSource =
	| FillIconSource
	| StrokedOutlineIconSource
	| ExpandedOutlineIconSource
	| DuoToneIconSource
	| ColorIconSource;

type IconGlyphProps = Omit<
	SVGProps<SVGSVGElement>,
	"color" | "width" | "height"
> & {
	readonly size?: number;
	readonly color?: string;
	readonly secondaryColor?: string;
	readonly label?: string;
};

export function IconGlyph({
	source,
	variant,
	...props
}: {
	readonly source: IconGlyphSource;
	readonly variant: AnyIconVariant;
} & IconGlyphProps) {
	const Icon = useMemo(() => {
		if (variant === "Color")
			return createColorIcon("IconGlyph", source as ColorIconSource);
		if (variant === "Mono" || variant === "Fill")
			return createFillIcon("IconGlyph", source as FillIconSource);
		if (variant === "Outline")
			return createOutlineIcon(
				"IconGlyph",
				source as StrokedOutlineIconSource | ExpandedOutlineIconSource,
			);
		return createDuoToneIcon("IconGlyph", source as DuoToneIconSource);
	}, [source, variant]);
	return <Icon {...props} />;
}
