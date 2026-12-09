/** Contrato del tooling de iconos: variantes, rutas y nombres generados. */

import { ICON_VARIANTS, type IconVariant } from "./foundation.ts";

export { ICON_VARIANTS, type IconVariant };

export function isIconVariant(value: string): value is IconVariant {
	return (ICON_VARIANTS as readonly string[]).includes(value);
}

/** Nombre del fichero para cada variante, en kebab-case. */
export const VARIANT_SLUGS: Readonly<Record<IconVariant, string>> = {
	Fill: "fill",
	Outline: "outline",
	DuoTone: "duo-tone",
	DuoToneOutline: "duo-tone-outline",
};

/** Mapa inverso para resolver variantes desde los nombres de fichero. */
export const VARIANT_BY_SLUG: ReadonlyMap<string, IconVariant> = new Map(
	ICON_VARIANTS.map((variant) => [VARIANT_SLUGS[variant], variant]),
);

export const ICONS_PACKAGE_DIR = "packages/icons";
export const ICONS_SOURCE_DIR = `${ICONS_PACKAGE_DIR}/icons`;

export const GENERATED_BANNER =
	"// GENERADO POR `bun run icon:register`. No lo edites a mano.\n";

export function iconSourcePath(slug: string, variant: IconVariant): string {
	return `${ICONS_SOURCE_DIR}/${slug}/${VARIANT_SLUGS[variant]}.svg`;
}

export function componentName(name: string, variant: IconVariant): string {
	return `${name}${variant}`;
}
