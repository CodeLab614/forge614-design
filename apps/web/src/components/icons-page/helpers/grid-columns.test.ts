import { describe, expect, it } from "vitest";
import { gridColumns } from "./grid-columns";

describe("gridColumns", () => {
	it("computes fixed-width columns and the matching content width", () => {
		expect(gridColumns(360, 16)).toEqual({ cols: 2, width: 280 });
		expect(gridColumns(600, 8)).toEqual({ cols: 4, width: 568 });
	});
});
