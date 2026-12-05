import { describe, expect, it } from "vitest";
import { collectSvgChunks } from "../cli.ts";

async function* chunks(values: readonly string[]): AsyncIterable<string> {
	for (const value of values) yield value;
}

describe("lectura del SVG por tubería", () => {
	it("falla con un mensaje claro al superar el límite", async () => {
		await expect(collectSvgChunks(chunks(["123", "45"]), 4)).rejects.toThrow(
			"El SVG supera el límite de 4 caracteres.",
		);
	});

	it("conserva un carácter multibyte dividido en chunks decodificados", async () => {
		// process.stdin.setEncoding("utf8") recompone bytes divididos antes de emitir strings;
		// aquí se simulan los dos fragmentos ya decodificados que recibe el acumulador.
		await expect(collectSvgChunks(chunks(["caf", "é"]), 10)).resolves.toBe(
			"café",
		);
	});
});
