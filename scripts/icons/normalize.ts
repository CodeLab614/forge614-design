/** Entrada única del SVG: parseo estricto, sanitización y normalización por variante. */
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
	const safe = sanitizeSvg(parsed.root);
	if (safe.kind === "error") return { kind: "error", problems: safe.problems };
	if (variant === "Color") {
		const nonHexFill = safe.conversions.find((conversion) => {
			const original = conversion.match(/fill: (.*?) → /)?.[1];
			return (
				original !== undefined &&
				!/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(original)
			);
		});
		if (nonHexFill !== undefined)
			return {
				kind: "error",
				problems: ["Color solo admite rellenos hexadecimales #rgb o #rrggbb"],
			};
	}
	const result = normalizeIcon(safe.root, variant);
	return result.kind === "ok"
		? { ...result, conversions: [...safe.conversions, ...result.conversions] }
		: result;
}
