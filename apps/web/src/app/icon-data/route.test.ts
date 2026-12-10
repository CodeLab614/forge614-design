import { describe, expect, it } from "vitest";
import { ICON_DATA_VERSION } from "../../../../../packages/icons/src/generated/icon-data-version";
import { GET } from "./route";

describe("GET /icon-data", () => {
	it("returns requested geometry with a build-versioned immutable cache", async () => {
		const response = await GET(
			new Request(
				`http://localhost/icon-data?v=${ICON_DATA_VERSION}&ids=users-fill`,
			),
		);
		const payload = await response.json();

		expect(response.status).toBe(200);
		expect(Object.keys(payload.data)).toEqual(["users-fill"]);
		expect(response.headers.get("Cache-Control")).toContain("immutable");
		expect(response.headers.has("ETag")).toBe(false);
	});

	it("rejects unknown ids and batches above the configured limit", async () => {
		const missing = await GET(
			new Request(
				`http://localhost/icon-data?v=${ICON_DATA_VERSION}&ids=missing-fill`,
			),
		);
		const tooMany = await GET(
			new Request(
				`http://localhost/icon-data?v=${ICON_DATA_VERSION}&ids=${Array.from({ length: 81 }, () => "users-fill").join(",")}`,
			),
		);

		expect(missing.status).toBe(404);
		expect(await missing.json()).toMatchObject({
			error: "Unknown icon id: missing-fill",
		});
		expect(tooMany.status).toBe(400);
	});

	it.each(["constructor", "toString", "__proto__", "Bad-ID", "a--b"])(
		"returns a clear 400 for invalid id %s",
		async (id) => {
			const response = await GET(
				new Request(
					`http://localhost/icon-data?v=${ICON_DATA_VERSION}&ids=${encodeURIComponent(id)}`,
				),
			);

			expect(response.status).toBe(400);
			expect(await response.json()).toMatchObject({
				error: `Invalid icon id: ${id}`,
			});
		},
	);
});
