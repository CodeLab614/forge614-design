import { describe, expect, it } from "vitest";
import { probeColorOpacityConversions } from "../probes/color-opacity.ts";
import { probeDuoToneOrder } from "../probes/duotone-order.ts";
import {
	probeDuoToneColorCount,
	probeDuoToneOutline,
	probeNaming,
	probeNormalization,
	probeVariants,
	probeViewBoxContract,
} from "../probes/pipeline.ts";
import {
	probeEvasions,
	probeRejections,
	probeXmlParser,
} from "../probes/security.ts";

const probes = [
	["variantes", probeVariants],
	["DuoTone color count", probeDuoToneColorCount],
	["DuoTone outline", probeDuoToneOutline],
	["contrato de viewBox", probeViewBoxContract],
	["normalización", probeNormalization],
	["nombres", probeNaming],
	["rechazos de seguridad", probeRejections],
	["evasiones de seguridad", probeEvasions],
	["parser XML", probeXmlParser],
	["orden DuoTone", probeDuoToneOrder],
	["conversiones de color y opacidad", probeColorOpacityConversions],
] as const;

describe("sondas del pipeline de iconos", () => {
	for (const [name, probe] of probes) {
		it(`pasa ${name} y ejecuta comprobaciones`, async () => {
			const result = await probe();
			expect(result.problems, JSON.stringify(result.problems)).toHaveLength(0);
			expect(result.checks).toBeGreaterThan(0);
		});
	}
});
