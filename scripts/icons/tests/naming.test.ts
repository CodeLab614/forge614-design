import { describe, expect, it } from "vitest";
import { parseIconMetadata } from "../category.ts";
import { nameFromSlug, normalizeIconName } from "../naming.ts";

describe("normalización del nombre de iconos", () => {
	it("conserva acrónimos y deja el slug para que lo indique quien registra", () => {
		const result = normalizeIconName("PostgreSQL");

		expect(result).toMatchObject({
			kind: "ok",
			name: "PostgreSQL",
		});
		if (result.kind === "ok") expect(result.slug).toBeUndefined();
	});

	it("sigue derivando slugs para nombres sin mayúsculas seguidas", () => {
		expect(normalizeIconName("ArrowDown")).toEqual({
			kind: "ok",
			name: "ArrowDown",
			slug: "arrow-down",
		});
	});

	it("nameFromSlug conserva su derivación convencional aunque no puede recuperar acrónimos", () => {
		expect(nameFromSlug("arrow-down")).toEqual({
			kind: "ok",
			name: "ArrowDown",
			slug: "arrow-down",
		});
	});

	it("acepta acrónimos en el nombre explícito de meta.json", () => {
		expect(
			parseIconMetadata('{"category":"brands","name":"PostgreSQL"}'),
		).toEqual({ category: "brands", name: "PostgreSQL" });
	});

	it.each(["lowercase", "Postgre-SQL", "PostgreSQLColor"])(
		"rechaza el nombre inválido %s en los metadatos",
		(name) => {
			expect(
				parseIconMetadata(JSON.stringify({ category: "brands", name })),
			).toHaveProperty("problem");
		},
	);
});
