/** Entrada única del SVG: parseo estricto, sanitización y normalización por variante. */
import type { IconVariant } from "./contract.ts";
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
	variant: IconVariant,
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
	const result = normalizeIcon(safe.root, variant);
	return result.kind === "ok"
		? { ...result, conversions: [...safe.conversions, ...result.conversions] }
		: result;
}
