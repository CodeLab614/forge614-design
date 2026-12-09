import { describe, expect, it, vi } from "vitest";
import { toSingleValue } from "./to-single-value";

describe("toSingleValue", () => {
	it("ignores an empty group value and reports the first selected value", () => {
		const onValueChange = vi.fn();

		toSingleValue([], onValueChange);
		toSingleValue(["light"], onValueChange);

		expect(onValueChange).toHaveBeenCalledTimes(1);
		expect(onValueChange).toHaveBeenCalledWith("light");
	});
});
