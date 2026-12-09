import { describe, expect, it } from "vitest";
import { nextVisibleSlug } from "./next-visible-slug";

describe("nextVisibleSlug", () => {
	const visible = ["arrow", "heart", "users"];

	it("moves forward with circular wrap", () => {
		expect(nextVisibleSlug(visible, "users", 1)).toBe("arrow");
	});

	it("moves backward with circular wrap", () => {
		expect(nextVisibleSlug(visible, "arrow", -1)).toBe("users");
	});

	it("returns the current item when it is the only visible item", () => {
		expect(nextVisibleSlug(["heart"], "heart", 1)).toBe("heart");
	});
});
