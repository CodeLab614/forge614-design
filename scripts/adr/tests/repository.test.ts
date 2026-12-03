import { describe, expect, it } from "vitest";

import { planIndexes } from "../build-index.ts";
import { readAdrSources, readIndex } from "../repository.ts";

describe("los ADRs del repositorio", () => {
	it("cumplen el formato, van a la par en los dos idiomas y sus índices están al día", () => {
		const root = process.cwd();
		const readmes = { es: readIndex(root, "es"), en: readIndex(root, "en") };
		const planned = planIndexes(readAdrSources(root), readmes);
		expect(planned).toEqual({ kind: "ok", value: readmes });
	});
});
