import { describe, expect, it } from "vitest";
import { probeNegativeRegistry } from "../probes/negative.ts";
import { probeRegistry } from "../probes/registry.ts";

describe("sondas del registro de iconos", () => {
	for (const [name, probe] of [
		["registro", probeRegistry],
		["casos negativos", probeNegativeRegistry],
	] as const) {
		it(`pasa ${name} y ejecuta comprobaciones`, async () => {
			const result = await probe();
			expect(result.problems, JSON.stringify(result.problems)).toHaveLength(0);
			expect(result.checks).toBeGreaterThan(0);
		});
	}
});
