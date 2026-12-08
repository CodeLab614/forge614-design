import { describe, expect, it } from "vitest";
import { applySecondary, resetDockState } from "./icons-studio";

describe("IconsStudio state updates", () => {
	it("switches to the matching DuoTone variant when a secondary color is selected", () => {
		const state = {
			query: "users",
			variant: "Outline" as const,
			category: "all" as const,
			size: 32,
		};
		expect(applySecondary(state, "#5b8def")).toEqual({
			...state,
			variant: "DuoTone",
			secondary: "#5b8def",
		});
		expect(
			applySecondary({ ...state, variant: "Outline" }, "#5b8def").variant,
		).toBe("DuoTone");
		expect(
			applySecondary({ ...state, variant: "Fill" }, "#5b8def").variant,
		).toBe("DuoTone");
		expect(
			applySecondary({ ...state, variant: "DuoToneOutline" }, undefined)
				.variant,
		).toBe("DuoToneOutline");
	});

	it("resets dock settings while preserving the search query", () => {
		expect(
			resetDockState({
				query: "users",
				variant: "DuoTone" as const,
				size: 42,
				category: "brands" as const,
				primary: "#ff0000",
				secondary: "#00ff00",
			}),
		).toEqual({
			query: "users",
			variant: "Outline",
			size: 28,
			category: "all",
			primary: undefined,
			secondary: undefined,
		});
	});
});
