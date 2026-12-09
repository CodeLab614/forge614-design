import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { applyRegistration, planRegistration } from "../../register.ts";
import { applyBatch } from "../apply.ts";
import { applyAndValidate } from "../cli.ts";
import { renderContactSheet } from "../contact-sheet.ts";
import { suggestBatch } from "../match.ts";
import { prepareBrand, squareViewBox } from "../prepare.ts";
import { loadLogos, loadSimpleIcons } from "../sources.ts";

const fixtures = resolve("scripts/icons/import/tests/fixtures");

describe("importador de marcas", () => {
	it("lee fuentes de fixtures, empareja alias y detecta faltantes", async () => {
		const si = await loadSimpleIcons(fixtures);
		const logos = await loadLogos({
			sha: "fixture",
			cacheDir: ".cache",
			root: fixtures,
		});
		expect(
			suggestBatch(
				[
					"A Brand",
					"Alpha Legacy",
					"Alpha Local",
					"No Existe",
					"MongoDB",
					"PostgreSQL",
				],
				si,
				logos,
			),
		).toEqual([
			{ name: "ABrand", slug: "alpha", simpleIcons: "alpha", logos: "alpha" },
			{
				name: "AlphaLegacy",
				slug: "alpha",
				simpleIcons: "alpha",
				logos: "alpha",
			},
			{
				name: "AlphaLocal",
				slug: "alpha",
				simpleIcons: "alpha",
				logos: "alpha",
			},
			{ name: "NoExiste", slug: "noexiste", simpleIcons: null, logos: null },
			{ name: "MongoDb", slug: "mongodb", simpleIcons: null, logos: null },
			{
				name: "PostgreSql",
				slug: "postgresql",
				simpleIcons: null,
				logos: null,
			},
		]);
	});

	it("selecciona -icon, separa logos por proporción y valida SVG Color", async () => {
		const si = await loadSimpleIcons(fixtures);
		const logos = await loadLogos({
			sha: "fixture",
			cacheDir: ".cache",
			root: fixtures,
		});
		const alpha = prepareBrand(
			{ name: "Alpha", simpleIcons: "alpha", logos: "alpha" },
			si,
			logos,
		);
		expect(alpha.color.status).toBe("ok");
		if (alpha.color.status !== "ok")
			throw new Error(JSON.stringify(alpha.color));
		expect(typeof alpha.color.svg).toBe("string");
		expect(String(alpha.color.svg).includes('viewBox="-3 0 262 262"')).toBe(
			true,
		);
		expect(String(alpha.color.svg).includes("#ff0000")).toBe(true);
		expect(alpha.mono.status === "ok" && alpha.mono.svg).not.toMatch(
			/role=|<title/,
		);
		expect(alpha.color.status === "ok" && alpha.color.svg).not.toMatch(
			/preserveAspectRatio|<title/,
		);
		const beta = prepareBrand(
			{ name: "Beta", simpleIcons: "beta", logos: "beta" },
			si,
			logos,
		);
		expect(beta.color).toMatchObject({
			status: "separated",
			reason: "degradados o máscaras (no admitidos en Color)",
		});
		expect(beta.mono).toMatchObject({
			status: "separated",
			reason: expect.stringContaining("GPL-3.0"),
		});
		const wide = prepareBrand(
			{ name: "Wide", simpleIcons: null, logos: "wide" },
			si,
			logos,
		);
		expect(wide.color).toMatchObject({
			status: "separated",
			reason: expect.stringContaining("proporción fuera de 0,5–2"),
		});
		const noDimensions = prepareBrand(
			{ name: "NoDimensions", simpleIcons: null, logos: "wide" },
			si,
			[
				{
					name: "Wide",
					shortname: "wide",
					files: ["wide.svg"],
					svgs: { "wide.svg": '<svg><path fill="#f00" d="M0 0h1v1z"/></svg>' },
				},
			],
		);
		expect(noDimensions.color).toMatchObject({
			status: "separated",
			reason: expect.stringContaining("no tiene viewBox ni medidas"),
		});
		expect(
			prepareBrand(
				{ name: "Gamma", simpleIcons: "gamma", logos: null },
				si,
				logos,
			).color,
		).toEqual({ status: "missing" });
	});

	it("admite los límites 0,5 y 2, y separa Color de un único color neutro", async () => {
		const si = await loadSimpleIcons(fixtures);
		const makeLogos = (width: number, height: number) => [
			{
				name: "Shape",
				shortname: "shape",
				files: ["shape.svg"],
				svgs: {
					"shape.svg": `<svg viewBox="0 0 ${width} ${height}"><path fill="#f00" d="M0 0h1v1z"/><path fill="#00f" d="M1 1h1v1z"/></svg>`,
				},
			},
		];
		for (const [width, height] of [
			[1, 2],
			[2, 1],
		] as const) {
			expect(
				prepareBrand(
					{ name: "Shape", simpleIcons: null, logos: "shape" },
					si,
					makeLogos(width, height),
				).color.status,
			).toBe("ok");
		}
		expect(
			prepareBrand(
				{ name: "Shape", simpleIcons: null, logos: "shape" },
				si,
				makeLogos(99, 100),
			).color.status,
		).toBe("ok");
		for (const [width, height] of [
			[49, 100],
			[201, 100],
		] as const) {
			expect(
				prepareBrand(
					{ name: "Shape", simpleIcons: null, logos: "shape" },
					si,
					makeLogos(width, height),
				).color,
			).toMatchObject({
				status: "separated",
				reason: expect.stringContaining("proporción fuera de 0,5–2"),
			});
		}
		const brandWithFills = (...fills: string[]) =>
			prepareBrand(
				{ name: "Shape", simpleIcons: null, logos: "shape" },
				[],
				[
					{
						name: "Shape",
						shortname: "shape",
						files: ["shape.svg"],
						svgs: {
							"shape.svg": `<svg viewBox="0 0 24 24">${fills
								.map(
									(fill, index) =>
										`<path fill="${fill}" d="M${index} ${index}h1v1z"/>`,
								)
								.join("")}</svg>`,
						},
					},
				],
			).color;
		for (const fill of ["#000000", "#ffffff", "#161614", "#808080"])
			expect(brandWithFills(fill, fill)).toMatchObject({
				status: "separated",
				reason: "un solo color neutro: ya lo cubre Mono",
			});
		expect(brandWithFills("#61dafb").status).toBe("ok");
		expect(brandWithFills("#000000", "#61dafb").status).toBe("ok");
	});

	it("agrupa el motivo de un solo color neutro en la hoja", () => {
		const reason = "un solo color neutro: ya lo cubre Mono";
		const html = renderContactSheet("001-fixture", [
			{
				name: "Shape",
				simpleIcons: null,
				logos: null,
				mono: { status: "missing" },
				color: { status: "separated", reason },
			},
		]);
		expect(html.match(/un solo color neutro: ya lo cubre Mono/g)).toHaveLength(
			1,
		);
	});

	it("deduplica problemas repetidos al separar una variante Color", () => {
		const separated = prepareBrand(
			{ name: "Shape", simpleIcons: null, logos: "shape" },
			[],
			[
				{
					name: "Shape",
					shortname: "shape",
					files: ["shape-icon.svg"],
					svgs: {
						"shape-icon.svg":
							'<svg viewBox="0 0 24 24"><defs><linearGradient id="a"/><linearGradient id="b"/></defs><mask id="m"/><g transform="scale(1)"><g transform="scale(2)"><path fill="url(#a)" d="M0 0h1v1z"/><rect fill="url(#b)" x="1" y="1" width="1" height="1"/></g></g></svg>',
					},
				},
			],
		).color;
		expect(separated.status).toBe("separated");
		if (separated.status !== "separated")
			throw new Error("esperaba separación");
		expect(separated.reason.length).toBeLessThan(120);
		expect(separated.reason).not.toContain("Los iconos solo llevan formas");
		expect(separated.reason).toContain(
			"degradados o máscaras (no admitidos en Color)",
		);
		expect(separated.reason).toContain("<g transform> no admitido");
		expect(separated.details).toContain("Los iconos solo llevan formas");
		expect(separated.details).toContain(
			"una `url(…)` referencia un recurso o un gradiente",
		);
	});

	it("cuadra viewBoxes sin deformar el dibujo", () => {
		expect(squareViewBox("0 0 256 262")).toBe("-3 0 262 262");
		expect(squareViewBox("0 0 24 24")).toBe("0 0 24 24");
		const original =
			'<path fill="#f00" fill-rule="evenodd" clip-rule="evenodd" d="M1 2h3v4z"/><path fill="#00f" d="M4 5h2v2z"/>';
		const prepared = prepareBrand(
			{ name: "Alpha", simpleIcons: null, logos: "alpha" },
			[],
			[
				{
					name: "Alpha",
					shortname: "alpha",
					files: ["alpha-icon.svg"],
					svgs: {
						"alpha-icon.svg": `<svg viewBox="0 0 20 24">${original}</svg>`,
					},
				},
			],
		);
		expect(prepared.color.status === "ok" && prepared.color.svg).toContain(
			'd="M1 2h3v4z"',
		);
		const mono = prepareBrand(
			{ name: "Alpha", simpleIcons: "rules", logos: null },
			[
				{
					title: "Rules",
					slug: "rules",
					svg: '<svg viewBox="0 0 24 24"><path d="M1 2h3v4z" fill-rule="evenodd" clip-rule="evenodd"/></svg>',
				},
			],
			[],
		).mono;
		expect(mono.status === "ok" && mono.svg).toContain('fill-rule="evenodd"');
		expect(mono.status === "ok" && mono.svg).toContain('clip-rule="evenodd"');
	});

	it("genera una hoja estática con cada marca y motivo", async () => {
		const si = await loadSimpleIcons(fixtures);
		const logos = await loadLogos({
			sha: "fixture",
			cacheDir: ".cache",
			root: fixtures,
		});
		const entries = [
			{ name: "Alpha", simpleIcons: "alpha", logos: "alpha" },
			{ name: "Beta", simpleIcons: "beta", logos: "beta" },
			{ name: "Wide", simpleIcons: null, logos: "wide" },
		];
		const brands = entries.map((entry) => prepareBrand(entry, si, logos));
		const html = renderContactSheet("001-fixture", brands);
		expect(html).toContain("Alpha");
		expect(html).toContain("linearGradient");
		expect(html).toContain("Licencia propia no admitida: GPL-3.0");
		expect(html).toContain(
			"proporción fuera de 0,5–2: probablemente un logotipo con nombre",
		);
		expect(html).not.toMatch(/<script|href\s*=/i);
		expect(html).not.toMatch(
			/(?:^|[;{])\s*(?:border(?!-radius)(?:-[\w-]+)?|outline(?:-[\w-]+)?|box-shadow)\s*:/i,
		);
		expect(html).toContain("Mono · oscuro");
		expect(html).toContain("Mono · claro");
		expect(html).toMatch(
			/\.sample\.dark\s+\.drawing\.mono\s+svg\{filter:invert\(1\)\}/,
		);
		expect(html).toContain("versiones Mono");
		expect(html).toContain("Motivos únicos");
		expect(html.match(/Licencia propia no admitida/g)).toHaveLength(1);
	});

	it("--apply registra solo variantes válidas con atribución por fuente", async () => {
		const root = mkdtempSync(join(tmpdir(), "forge614-import-"));
		try {
			const si = await loadSimpleIcons(fixtures);
			const logos = await loadLogos({
				sha: "fixture",
				cacheDir: ".cache",
				root: fixtures,
			});
			const brand = prepareBrand(
				{ name: "Alpha", simpleIcons: "alpha", logos: "alpha" },
				si,
				logos,
			);
			expect(applyBatch([brand], root)).toMatchObject({
				registered: ["AlphaMono", "AlphaColor"],
			});
			expect(
				readFileSync(
					join(root, "packages/icons/icons/alpha/attribution.json"),
					"utf8",
				),
			).toContain("SVG Logos");
			const attribution = JSON.parse(
				readFileSync(
					join(root, "packages/icons/icons/alpha/attribution.json"),
					"utf8",
				),
			);
			expect(attribution).toMatchObject({
				source: "Simple Icons",
				author: "Simple Icons contributors",
				license: "MIT",
				url: "https://github.com/simple-icons/simple-icons",
				original: "Alpha",
			});
			expect(attribution.variants.color).toMatchObject({
				source: "SVG Logos",
				author: "Gil Barbara",
				license: "CC0-1.0",
				url: "https://github.com/gilbarbara/logos",
				original: "alpha-icon",
			});
			const second = prepareBrand(
				{ name: "Alpha", simpleIcons: "alpha", logos: "alpha" },
				si,
				logos,
			);
			expect(applyBatch([second], root)).toMatchObject({
				skipped: ["AlphaMono", "AlphaColor"],
			});
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("--apply usa el slug explícito de la tanda", () => {
		const root = mkdtempSync(join(tmpdir(), "forge614-import-slug-"));
		try {
			const result = applyBatch(
				[
					{
						name: "GitHub",
						slug: "github",
						simpleIcons: null,
						logos: null,
						mono: {
							status: "ok",
							svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#111111" d="M1 1h22v22H1z"/></svg>',
							attribution: {
								source: "Mono Source",
								author: "Mono Author",
								license: "CC0-1.0",
								url: "https://example.com/mono",
							},
							sourceFile: "icons/github.svg",
						},
						color: { status: "missing" },
					},
				],
				root,
			);
			expect(result.problems).toEqual([]);
			expect(result.registered).toEqual(["GitHubMono"]);
			expect(
				readFileSync(
					join(root, "packages/icons/icons/github/mono.svg"),
					"utf8",
				),
			).toContain("<svg");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("--apply con variantes mezcladas registra solo la versión válida", async () => {
		const root = mkdtempSync(join(tmpdir(), "forge614-import-mixed-"));
		try {
			const si = await loadSimpleIcons(fixtures);
			const logos = await loadLogos({
				sha: "fixture",
				cacheDir: ".cache",
				root: fixtures,
			});
			const mixed = prepareBrand(
				{ name: "Alpha", simpleIcons: "alpha", logos: "beta" },
				si,
				logos,
			);
			const result = applyBatch([mixed], root);
			expect(result.registered).toEqual(["AlphaMono"]);
			expect(result.problems).toEqual([]);
			const attribution = readFileSync(
				join(root, "packages/icons/icons/alpha/attribution.json"),
				"utf8",
			);
			expect(attribution).toContain('"source": "Simple Icons"');
			expect(attribution).toContain('"author": "Simple Icons contributors"');
			expect(attribution).toContain('"license": "MIT"');
			expect(attribution).toContain(
				'"url": "https://github.com/simple-icons/simple-icons"',
			);
			expect(attribution).toContain('"original": "Alpha"');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("añade solo la variante ausente si la marca ya estaba registrada por otra vía", async () => {
		const root = mkdtempSync(join(tmpdir(), "forge614-import-existing-"));
		try {
			const si = await loadSimpleIcons(fixtures);
			const logos = await loadLogos({
				sha: "fixture",
				cacheDir: ".cache",
				root: fixtures,
			});
			const brand = prepareBrand(
				{ name: "Alpha", simpleIcons: "alpha", logos: "alpha" },
				si,
				logos,
			);
			const mono = brand.mono;
			expect(mono.status).toBe("ok");
			if (mono.status !== "ok") return;
			const plan = planRegistration(
				{
					name: "Alpha",
					variant: "Mono",
					svg: mono.svg,
					attribution: mono.attribution,
					category: "brands",
				},
				root,
			);
			expect(plan.kind).toBe("ok");
			if (plan.kind === "ok")
				expect(applyRegistration(plan.plan, root).kind).toBe("ok");
			expect(applyBatch([brand], root)).toMatchObject({
				registered: ["AlphaColor"],
				skipped: ["AlphaMono"],
			});
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("--apply valida al final y reporta las variantes que alcanzó a registrar si la validación falla", async () => {
		const root = mkdtempSync(join(tmpdir(), "forge614-import-validate-"));
		try {
			const si = await loadSimpleIcons(fixtures);
			const logos = await loadLogos({
				sha: "fixture",
				cacheDir: ".cache",
				root: fixtures,
			});
			const brand = prepareBrand(
				{ name: "Alpha", simpleIcons: "alpha", logos: "alpha" },
				si,
				logos,
			);
			expect(() =>
				applyAndValidate([brand], root, () => ({
					status: 1,
					output: "sonda fallida",
				})),
			).toThrow(
				/Registradas: AlphaMono, AlphaColor[\s\S]*icons:validate falló[\s\S]*sonda fallida/,
			);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("--apply explica qué variantes quedaron escritas y cuáles no tras un fallo intermedio", async () => {
		const root = mkdtempSync(join(tmpdir(), "forge614-import-partial-"));
		try {
			const si = await loadSimpleIcons(fixtures);
			const logos = await loadLogos({
				sha: "fixture",
				cacheDir: ".cache",
				root: fixtures,
			});
			const valid = prepareBrand(
				{ name: "Alpha", simpleIcons: "alpha", logos: "alpha" },
				si,
				logos,
			);
			const invalid = { ...valid, name: "!!!" };
			expect(() =>
				applyAndValidate([valid, invalid], root, () => ({
					status: 0,
					output: "",
				})),
			).toThrow(
				/Registradas: AlphaMono, AlphaColor\.[\s\S]*No registradas: !!!Mono, !!!Color\.[\s\S]*caracteres no admitidos/,
			);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
