import { describe, expect, it } from "vitest";
import { createThemeDesignSystem } from "./tailwind-design-system";

describe("Tailwind design system adapter", () => {
	it("keeps the unstable API contract for theme candidates", async () => {
		const system = await createThemeDesignSystem(
			new URL("../../../themes/lienzo/tokens.css", import.meta.url).pathname,
		);
		expect(system).toHaveProperty("parseCandidate");
		expect(system).toHaveProperty("candidatesToCss");
		expect(system.utilities.has("bg", "functional")).toBe(true);
		expect(system.parseCandidate("bg-red-500").length).toBeGreaterThan(0);
		expect(system.parseCandidate("outlined")).toHaveLength(0);
		expect(system.candidatesToCss(["bg-red-500"])).toEqual([null]);
		expect(system.candidatesToCss(["bg-cover"])[0]).not.toBeNull();
	});
});
