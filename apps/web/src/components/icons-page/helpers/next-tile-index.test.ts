import { describe, expect, it } from "vitest";
import { nextTileIndex } from "./next-tile-index";

describe("nextTileIndex", () => {
	it("moves by the grid and handles Home and End", () => {
		expect(nextTileIndex(1, "ArrowRight", 3, 7)).toBe(2);
		expect(nextTileIndex(1, "ArrowDown", 3, 7)).toBe(4);
		expect(nextTileIndex(5, "Home", 3, 7)).toBe(0);
		expect(nextTileIndex(0, "End", 3, 7)).toBe(6);
		expect(nextTileIndex(5, "ArrowDown", 3, 7)).toBe(6);
	});
});
