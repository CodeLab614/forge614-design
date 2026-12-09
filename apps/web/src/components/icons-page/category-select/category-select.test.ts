import { describe, expect, it } from "vitest";
import { categoryOptions } from "./options";

describe("categoryOptions", () => {
	it("lists All first and populated categories in catalog order", () => {
		expect(
			categoryOptions(
				{
					brands: 2,
					charts: 1,
					actions: 1,
					arrows: 0,
					status: 0,
					navigation: 0,
					communication: 0,
					devices: 0,
					people: 0,
					commerce: 0,
					weather: 0,
				},
				"all",
			),
		).toEqual([
			{ category: "all", count: undefined, selected: true },
			{ category: "actions", count: 1, selected: false },
			{ category: "charts", count: 1, selected: false },
			{ category: "brands", count: 2, selected: false },
		]);
	});

	it("keeps a selected category with zero matches and marks it selected", () => {
		const options = categoryOptions(
			{
				brands: 0,
				charts: 1,
				actions: 0,
				arrows: 0,
				status: 0,
				navigation: 0,
				communication: 0,
				devices: 0,
				people: 0,
				commerce: 0,
				weather: 0,
			},
			"brands",
		);

		expect(options).toEqual([
			{ category: "all", count: undefined, selected: false },
			{ category: "charts", count: 1, selected: false },
			{ category: "brands", count: 0, selected: true },
		]);
	});
});
