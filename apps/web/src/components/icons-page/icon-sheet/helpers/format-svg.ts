import type { AnyIconVariant } from "@forge614-design/icons";

export function sheetSvgColors(
	variant: AnyIconVariant,
	primary?: string,
	secondary?: string,
): { readonly primary?: string; readonly secondary?: string } {
	if (variant === "Color") {
		return { primary: undefined, secondary: undefined };
	}
	return { primary, secondary };
}

export function formatSvg(
	svgElementHtml: string,
	{
		size,
		primary,
		secondary,
	}: {
		readonly size: number;
		readonly primary?: string;
		readonly secondary?: string;
	},
): string {
	const withoutAccessibility = svgElementHtml
		.replace(/\s(?:aria-[\w-]+|role|focusable)="[^"]*"/g, "")
		.replace(/\sdata-[\w:-]+(?:="[^"]*")?/g, "");
	const rootMatch = withoutAccessibility.match(/^<svg\b[^>]*>/);
	if (!rootMatch) return "";
	const normalizedRoot = rootMatch[0]
		.replace(/\s(?:xmlns|width|height|style)="[^"]*"/g, "")
		.replace(
			/^<svg\b/,
			`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"`,
		);
	const root =
		`${normalizedRoot}${withoutAccessibility.slice(rootMatch[0].length)}`
			.replaceAll(
				"var(--icon-secondary, color-mix(in srgb, currentColor 38%, transparent))",
				secondary ?? "#aaaaaa",
			)
			.replaceAll("currentColor", primary ?? "#000000");
	return root.replace(/>\s+</g, "><").replace(/\s+/g, " ").trim();
}
