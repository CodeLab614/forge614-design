import { describe, expect, it } from "vitest";
import { COLOR_PRESETS } from "../constants";
import {
	hexToHsv,
	hsvToHex,
	isLightColor,
	nextHsv,
	normalizeHex,
} from "./color";
import { type HexFieldState, hexFieldReducer } from "./hex-field";

describe("color helpers", () => {
	it.each([
		["#abc", "#aabbcc"],
		["abc", "#aabbcc"],
		["#AABBCC", "#aabbcc"],
		["aabbcc", "#aabbcc"],
	])("normalizes %s to %s", (input, expected) => {
		expect(normalizeHex(input)).toBe(expected);
	});

	it.each(["#ggg", "12345", "#1234567", ""])("rejects %s", (input) => {
		expect(normalizeHex(input)).toBeUndefined();
	});

	it("round-trips every preset through HSV", () => {
		for (const color of COLOR_PRESETS) {
			expect(hsvToHex(hexToHsv(color))).toBe(color);
		}
	});

	it("distinguishes light and dark colors by perceived brightness", () => {
		expect(isLightColor("#f2f2f3")).toBe(true);
		expect(isLightColor("#232325")).toBe(false);
	});

	it.each([
		[{ h: 220, s: 0.5, v: 0.5 }, "#f2f2f3", 220],
		[{ h: 220, s: 0.5, v: 0.5 }, "#232325", 220],
	])(
		"preserves hue when selecting achromatic %s",
		(previous, hex, expectedHue) => {
			expect(nextHsv(previous, hex).h).toBe(expectedHue);
		},
	);

	it("keeps valid hex text editable until blur and restores invalid text", () => {
		let state: HexFieldState = { text: "", currentColor: undefined };
		state = hexFieldReducer(state, { type: "change", text: "abc" });
		expect(state).toEqual({ text: "abc", currentColor: "#aabbcc" });
		state = hexFieldReducer(state, { type: "change", text: "abcd" });
		expect(state).toEqual({ text: "abcd", currentColor: "#aabbcc" });
		state = hexFieldReducer(state, { type: "change", text: "abcdef" });
		expect(state).toEqual({ text: "abcdef", currentColor: "#abcdef" });
		state = hexFieldReducer(state, { type: "blur" });
		expect(state.text).toBe("ABCDEF");
		state = hexFieldReducer(state, { type: "change", text: "abcd" });
		state = hexFieldReducer(state, { type: "blur" });
		expect(state).toEqual({ text: "ABCDEF", currentColor: "#abcdef" });
		state = hexFieldReducer(state, { type: "change", text: "abc" });
		state = hexFieldReducer(state, { type: "blur" });
		expect(state.text).toBe("AABBCC");
	});
});
