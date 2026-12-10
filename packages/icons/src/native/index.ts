/**
 * `@forge614-design/icons` — la superficie pública en **React Native**.
 *
 * Es el fichero que resuelve la condición `react-native` de `exports`, así que lo alcanza Metro y
 * nadie más: el resolutor de Next no conoce esa condición y cae en `default`. Su gemelo de Web
 * (`../web/index.ts`) también exporta los tipos del contrato y los iconos web.
 *
 * ```tsx
 * import { type FillIconProps } from "@forge614-design/icons";
 * ```
 *
 * La superficie de props de React Native la define `react-native-svg`.
 */

export {
	type AnyIconVariant,
	type BaseIconProps,
	BRAND_VARIANTS,
	type BrandVariant,
	type ColorIconProps,
	DEFAULT_ICON_SIZE,
	type DuoToneIconProps,
	type ExpandedOutlineIconProps,
	type FillIconProps,
	ICON_VARIANTS,
	type IconVariant,
	isBrandVariant,
	type OutlineIconProps,
} from "../contract";
export * from "../generated/native";
