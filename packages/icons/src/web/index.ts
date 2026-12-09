/**
 * `@forge614-design/icons` — la superficie pública en **Web**.
 *
 * Es el fichero que resuelve la condición `default` de `exports`, así que lo alcanzan Next.js,
 * cualquier bundler de navegador y `tsc`. Su gemelo de React Native
 * (`../native/index.ts`) también exporta los tipos del contrato y los iconos de React Native.
 *
 * ```tsx
 * import { type FillIconProps } from "@forge614-design/icons";
 * ```
 *
 * Las props SVG adicionales solo están disponibles en esta plataforma.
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
export * from "../generated/web";
export type {
	WebColorIconProps,
	WebDuoToneIconProps,
	WebExpandedOutlineIconProps,
	WebFillIconProps,
	WebOutlineIconProps,
} from "./factory";
