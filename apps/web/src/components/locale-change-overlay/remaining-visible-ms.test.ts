import { describe, expect, it } from "vitest";
import { remainingVisibleMs } from "./remaining-visible-ms";

describe("remainingVisibleMs", () => {
	it("returns the remaining minimum visible time", () => {
		expect(remainingVisibleMs(100, 200, 450)).toBe(350);
	});

	it("returns zero after the minimum visible time", () => {
		expect(remainingVisibleMs(100, 700, 450)).toBe(0);
	});

	it("never returns a negative duration", () => {
		expect(remainingVisibleMs(100, 900, 450)).toBe(0);
	});
});
