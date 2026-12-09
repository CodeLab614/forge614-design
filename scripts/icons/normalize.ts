/** Entrada única del SVG: parseo estricto, sanitización y normalización por variante. */

import { parseCssColor } from "./colors.ts";
import type { Variant } from "./contract.ts";
import {
	type NormalizedIcon,
	type NormalizeResult,
	normalizeIcon,
} from "./normalize-variant.ts";
import { sanitizeSvg } from "./security.ts";
import { parseXml } from "./xml.ts";

export type { NormalizedIcon, NormalizeResult };
export { normalizeIcon };

export function parseIconSource(
	svg: string,
	variant: Variant,
): NormalizeResult {
	const parsed = parseXml(svg);
	if (parsed.kind === "error") {
		return {
			kind: "error",
			problems: [`el SVG no es XML válido: ${parsed.message}`],
		};
	}
	const safe = sanitizeSvg(parsed.root, variant === "Color");
	if (safe.kind === "error") return { kind: "error", problems: safe.problems };
	if (variant === "Color") {
		const nonHexColor = (element: typeof parsed.root): string | undefined => {
			for (const attribute of element.attributes) {
				if (attribute.name !== "fill" && attribute.name !== "stop-color")
					continue;
				if (/^url\(\s*#[A-Za-z_][\w.-]*\s*\)$/i.test(attribute.value)) continue;
				if (attribute.name === "stop-color" && parseCssColor(attribute.value))
					continue;
				if (!/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(attribute.value))
					return `${element.name} ${attribute.name}="${attribute.value}"`;
			}
			for (const child of element.children) {
				const found = nonHexColor(child);
				if (found !== undefined) return found;
			}
			return undefined;
		};
		const nonHexFill = nonHexColor(parsed.root);
		if (nonHexFill !== undefined)
			return {
				kind: "error",
				problems: [
					`Color solo admite colores hexadecimales #rgb o #rrggbb; recibido: ${nonHexFill}`,
				],
			};
	}
	const result = normalizeIcon(safe.root, variant);
	return result.kind === "ok"
		? { ...result, conversions: [...safe.conversions, ...result.conversions] }
		: result;
}
