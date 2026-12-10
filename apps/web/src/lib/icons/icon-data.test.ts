import { describe, expect, it } from "vitest";
import { MAX_ICON_DATA_IDS, selectIconData } from "./icon-data";

const geometry = { geometry: { viewBox: "0 0 24 24", shapes: [] } } as const;

describe("selectIconData", () => {
	it("returns only the requested geometry", () => {
		const result = selectIconData(["a-fill"], {
			"a-fill": { ...geometry, color: "#000000" },
			"b-fill": { ...geometry, color: "#ffffff" },
		});

		expect(result).toEqual({
			ok: true,
			data: { "a-fill": { ...geometry, color: "#000000" } },
		});
	});

	it("reports an unknown id and enforces the batch limit", () => {
		expect(selectIconData(["missing"], {})).toEqual({
			ok: false,
			status: 404,
			error: "Unknown icon id: missing",
		});
		expect(
			selectIconData(
				Array.from({ length: MAX_ICON_DATA_IDS + 1 }, (_, i) => `${i}`),
				{},
			),
		).toMatchObject({ ok: false, status: 400 });
	});

	it.each(["constructor", "toString", "__proto__", "Bad-ID", "a--b", "-a"])(
		"rejects invalid icon id %s",
		(id) => {
			expect(selectIconData([id], {})).toMatchObject({
				ok: false,
				status: 400,
				error: `Invalid icon id: ${id}`,
			});
		},
	);

	it("returns data without an object prototype", () => {
		const result = selectIconData(["a-fill"], {
			"a-fill": { ...geometry, color: "#000000" },
		});

		expect(result.ok && Object.getPrototypeOf(result.data)).toBeNull();
	});
});
