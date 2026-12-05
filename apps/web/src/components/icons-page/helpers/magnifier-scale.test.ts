import { describe, expect, it } from "vitest";
import { magnifierScale } from "./magnifier-scale";

describe("magnifierScale", () => {
	it.each([
		[230, 1],
		[115, 1.105],
		[0, 1.42],
	])("returns %s for distance %s", (distance, expected) => {
		expect(magnifierScale(distance)).toBeCloseTo(expected);
	});
});
