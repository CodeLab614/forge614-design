import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import svgpath from "svgpath";
import { describe, expect, it } from "vitest";
import { applyRegistration, planRegistration } from "../../register.ts";
import { parseXml } from "../../xml.ts";
import { applyBatch } from "../apply.ts";
import { applyAndValidate } from "../cli.ts";
import { renderContactSheet } from "../contact-sheet.ts";
import { suggestBatch, validateBatch } from "../match.ts";
import { prepareBrand, squareViewBox } from "../prepare.ts";
import { loadLogos, loadSimpleIcons } from "../sources.ts";

const fixtures = resolve("scripts/icons/import/tests/fixtures");

describe("importador de marcas", () => {
	it("propone slugs y nombres conservando las grafías de marca válidas", () => {
		const suggestions = suggestBatch(
			["Dotnet", "Dotenv", "Next.js", "100tb", "AWS Amplify", "Bun Color"],
			[
				{ title: "Dotnet", slug: "dotnet", svg: "" },
				{ title: "Dotenv", slug: "dotenv", svg: "" },
				{ title: "Next.js", slug: "nextdotjs", svg: "" },
				{ title: "100tb", slug: "100tb", svg: "" },
				{ title: "AWS Amplify", slug: "aws-amplify", svg: "" },
				{ title: "Bun Color", slug: "bun-color", svg: "" },
			],
			[],
		);
		expect(suggestions).toMatchObject([
			{ name: "Dotnet", slug: "dotnet" },
			{ name: "Dotenv", slug: "dotenv" },
			{ name: "NextJs", slug: "nextjs" },
			{ name: "", needsName: true },
			{ name: "AWSAmplify", slug: "aws-amplify" },
			{ name: "", needsName: true },
		]);
	});

	it("quita descripciones entre paréntesis al proponer nombres y antepone Dot", () => {
		expect(
			suggestBatch(
				[
					"AWS EC2 (Elastic Compute Cloud)",
					"AWS S3 (Simple Storage Service)",
					"Google Cloud Run (GCR)",
					".NET",
					"GitHub",
					"(solo descripción)",
				],
				[],
				[],
			),
		).toMatchObject([
			{ name: "AWSEC2", slug: "awsec2elasticcomputecloud" },
			{ name: "AWSS3", slug: "awss3simplestorageservice" },
			{ name: "GoogleCloudRun", slug: "googlecloudrungcr" },
			{ name: "DotNet", slug: "net" },
			{ name: "GitHub", slug: "github" },
			{ name: "", slug: "solodescripcion", needsName: true },
		]);
	});

	it("usa el shortname y conserva dot cuando no forma el sufijo dotjs", () => {
		expect(
			suggestBatch(
				["Dotnet", "Dotenv", "Node.js"],
				[
					{ title: "Dotnet", slug: "dotnet", svg: "" },
					{ title: "Dotenv", slug: "dotenv", svg: "" },
					{ title: "Node.js", slug: "nodedotjs", svg: "" },
				],
				[{ name: "Dotnet", shortname: "dotnet-icon", files: [], svgs: {} }],
			),
		).toMatchObject([
			{ slug: "dotnet" },
			{ slug: "dotenv" },
			{ slug: "nodejs" },
		]);
	});

	it("separa la segunda entrada con el mismo slug y slugs ocupados", () => {
		const entries = [
			{ name: "First Brand", slug: "shared", simpleIcons: null, logos: null },
			{ name: "Second Brand", slug: "shared", simpleIcons: null, logos: null },
			{
				name: "Different Brand",
				slug: "registered",
				simpleIcons: null,
				logos: null,
			},
		];
		expect(
			validateBatch(entries, [{ name: "Registered", slug: "registered" }]),
		).toMatchObject([
			{},
			{ reviewReason: "slug ocupado por FirstBrand" },
			{ reviewReason: "slug ocupado por Registered" },
		]);
	});

	it("acepta el nombre que se escribió para una sugerencia pendiente", () => {
		expect(
			validateBatch(
				[
					{
						name: "OneHundredTb",
						slug: "100tb",
						simpleIcons: null,
						logos: null,
						needsName: true,
						reviewReason: "nombre por revisar",
					},
				],
				[],
			),
		).toEqual([
			{ name: "OneHundredTb", slug: "100tb", simpleIcons: null, logos: null },
		]);
	});

	it("mantiene las entradas para revisar separadas y fuera de apply", () => {
		const brand = prepareBrand(
			{
				name: "",
				slug: "100tb",
				simpleIcons: null,
				logos: null,
				needsName: true,
				reviewReason: "nombre por revisar",
			},
			[],
			[],
		);
		expect(brand.mono).toEqual({
			status: "separated",
			reason: "nombre por revisar",
		});
		expect(brand.color).toEqual({
			status: "separated",
			reason: "nombre por revisar",
		});
		const root = mkdtempSync(join(tmpdir(), "forge614-import-review-"));
		try {
			expect(applyBatch([brand], root)).toEqual({
				registered: [],
				skipped: [],
				problems: [],
			});
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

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
			{ name: "MongoDB", slug: "mongodb", simpleIcons: null, logos: null },
			{
				name: "PostgreSQL",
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
			reason: expect.stringContaining("spreadMethod distinto de pad"),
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

	it("aplana transformaciones y conserva opacidad por forma en Color", () => {
		const prepare = (svg: string) =>
			prepareBrand(
				{ name: "Shape", simpleIcons: null, logos: "shape" },
				[],
				[
					{
						name: "Shape",
						shortname: "shape",
						files: ["shape-icon.svg"],
						svgs: { "shape-icon.svg": svg },
					},
				],
			).color;
		const translated = prepare(
			'<svg viewBox="0 0 24 24"><g transform="translate(10 5)"><path fill="#f00" d="M0 0h4v4H0z"/></g></svg>',
		);
		expect(translated.status).toBe("ok");
		if (translated.status === "ok") {
			expect(translated.svg).toContain('d="M10 5h4v4H10z"');
			expect(translated.svg).not.toContain("transform=");
		}
		const rotated = prepare(
			'<svg viewBox="0 0 24 24"><path transform="rotate(90) scale(2)" fill="#f00" d="M1 0h2v2z"/></svg>',
		);
		expect(rotated.status).toBe("ok");
		if (rotated.status === "ok")
			expect(rotated.svg).toContain('d="M0 2l0 4-4 0z"');
		const rect = prepare(
			'<svg viewBox="0 0 24 24"><g transform="scale(2)"><rect fill="#f00" x="1" y="2" width="3" height="4"/></g></svg>',
		);
		expect(rect.status).toBe("ok");
		if (rect.status === "ok") expect(rect.svg).toContain("<path ");
		const alpha = prepare(
			'<svg viewBox="0 0 24 24"><g opacity=".5"><path fill="#f00" opacity=".5" d="M0 0h4v4z"/></g></svg>',
		);
		expect(alpha.status).toBe("ok");
		if (alpha.status === "ok") expect(alpha.svg).toContain('opacity="0.25"');
	});

	it("clona gradientes userSpaceOnUse según la transformación de cada forma", () => {
		const result = prepareBrand(
			{ name: "Shape", simpleIcons: null, logos: "shape" },
			[],
			[
				{
					name: "Shape",
					shortname: "shape",
					files: ["shape-icon.svg"],
					svgs: {
						"shape-icon.svg":
							'<svg viewBox="0 0 24 24"><defs><linearGradient id="base" x1="0" y1="0" x2="10" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient><linearGradient id="derived" xlink:href="#base"/></defs><g transform="translate(5 0)"><path fill="url(#derived)" d="M0 0h4v4z"/><path fill="url(#derived)" d="M5 5h4v4z"/></g><path transform="translate(0 5)" fill="url(#derived)" d="M0 0h4v4z"/></svg>',
					},
				},
			],
		).color;
		expect(result.status, JSON.stringify(result)).toBe("ok");
		if (result.status !== "ok") return;
		expect(result.svg).toContain('gradientTransform="matrix(1,0,0,1,5,0)"');
		expect(result.svg).toContain('gradientTransform="matrix(1,0,0,1,0,5)"');
		expect(result.svg.match(/<linearGradient id=/g)).toHaveLength(4);
		expect(result.svg).toContain('fill="url(#derived-transform-1)"');
		expect(result.svg).toContain('fill="url(#derived-transform-2)"');
		expect(
			result.svg.match(/fill="url\(#derived-transform-1\)"/g),
		).toHaveLength(2);
		expect(result.svg).toContain('stop-color="#ff0000"');
		expect(result.svg).toContain('stop-color="#0000ff"');
		expect(result.svg).not.toContain("xlink:href");
	});

	it("compone gradientTransform userSpaceOnUse después de la matriz de la forma", () => {
		const prepare = (svg: string) =>
			prepareBrand(
				{ name: "Shape", simpleIcons: null, logos: "shape" },
				[],
				[
					{
						name: "Shape",
						shortname: "shape",
						files: ["shape-icon.svg"],
						svgs: { "shape-icon.svg": svg },
					},
				],
			).color;
		const radial = prepare(
			'<svg viewBox="0 0 24 24"><defs><radialGradient id="r" gradientUnits="userSpaceOnUse" cx="2" cy="3" r="4"><stop offset="0" stop-color="#f00"/></radialGradient></defs><path transform="scale(2)" fill="url(#r)" d="M0 0h4v4z"/></svg>',
		);
		expect(radial.status).toBe("ok");
		if (radial.status === "ok")
			expect(radial.svg).toContain('gradientTransform="matrix(2,0,0,2,0,0)"');

		const composed = prepare(
			'<svg viewBox="0 0 24 24"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" gradientTransform="rotate(45)" x2="10"><stop offset="0" stop-color="#f00"/></linearGradient></defs><path transform="translate(5 0)" fill="url(#g)" d="M0 0h4v4z"/></svg>',
		);
		expect(composed.status).toBe("ok");
		if (composed.status === "ok")
			expect(composed.svg).toContain(
				'gradientTransform="matrix(0.707107,0.707107,-0.707107,0.707107,5,0)"',
			);

		const identity = prepare(
			'<svg viewBox="0 0 24 24"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" gradientTransform="rotate(45)" x2="10"><stop offset="0" stop-color="#f00"/></linearGradient></defs><path transform="translate(0 0)" fill="url(#g)" d="M0 0h4v4z"/></svg>',
		);
		expect(identity.status).toBe("ok");
		if (identity.status === "ok") {
			expect(identity.svg).toContain('fill="url(#g)"');
			expect(identity.svg).not.toContain("g-transform-");
		}
	});

	it("compone el alfa de stop-color con stop-opacity", () => {
		const result = prepareBrand(
			{ name: "Shape", simpleIcons: null, logos: "shape" },
			[],
			[
				{
					name: "Shape",
					shortname: "shape",
					files: ["shape-icon.svg"],
					svgs: {
						"shape-icon.svg":
							'<svg viewBox="0 0 24 24"><defs><linearGradient id="a"><stop offset="0" stop-color="rgba(255,0,0,.5)" stop-opacity=".5"/><stop offset="1" stop-color="#ff000080"/></linearGradient></defs><path fill="url(#a)" d="M0 0h4v4z"/></svg>',
					},
				},
			],
		).color;
		expect(result.status).toBe("ok");
		if (result.status !== "ok") return;
		expect(result.svg).toContain('stop-color="#ff0000" stop-opacity="0.25"');
		expect(result.svg).toMatch(
			/stop-color="#ff0000" stop-opacity="0\.5019\d*"/,
		);
	});

	it("separa objectBoundingBox girado y aplana los demás gradientes transformables", () => {
		const prepare = (svg: string) =>
			prepareBrand(
				{ name: "Shape", simpleIcons: null, logos: "shape" },
				[],
				[
					{
						name: "Shape",
						shortname: "shape",
						files: ["shape-icon.svg"],
						svgs: { "shape-icon.svg": svg },
					},
				],
			).color;
		const gradient =
			'<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient></defs>';
		const rotated = prepare(
			`<svg viewBox="0 0 24 24">${gradient}<path transform="rotate(90)" fill="url(#g)" d="M1 0h2v2z"/></svg>`,
		);
		expect(rotated).toMatchObject({
			status: "separated",
			reason:
				"degradado relativo a la forma con giro o inclinación: no se puede aplanar con exactitud",
		});

		const translatedAndScaled = prepare(
			`<svg viewBox="0 0 24 24">${gradient}<path transform="translate(2 3) scale(2 1)" fill="url(#g)" d="M1 0h2v2z"/></svg>`,
		);
		expect(translatedAndScaled.status).toBe("ok");

		const userSpaceRotated = prepare(
			'<svg viewBox="0 0 24 24"><g transform="rotate(90)"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="10" y2="0"><stop offset="0" stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient></defs><path fill="url(#g)" d="M1 0h2v2z"/></g></svg>',
		);
		expect(userSpaceRotated.status).toBe("ok");
		if (userSpaceRotated.status === "ok") {
			expect(userSpaceRotated.svg).toContain(
				'gradientTransform="matrix(0,1,-1,0,0,0)"',
			);
		}
	});

	it("emite XML estricto al aplanar opacity, fill-opacity y rect", () => {
		const prepare = (svg: string) =>
			prepareBrand(
				{ name: "Shape", simpleIcons: null, logos: "shape" },
				[],
				[
					{
						name: "Shape",
						shortname: "shape",
						files: ["shape-icon.svg"],
						svgs: { "shape-icon.svg": svg },
					},
				],
			).color;
		const cases = [
			{
				svg: '<svg viewBox="0 0 24 24"><g transform="translate(1 0)" opacity=".5"><path fill="#f00" opacity=".5" d="M0 0h4v4z"/></g><path fill="#00f" d="M5 5h4v4z"/></svg>',
				opacity: 0.25,
			},
			{
				svg: '<svg viewBox="0 0 24 24"><g transform="translate(1 0)" opacity=".5"><path fill="#f00" fill-opacity=".4" d="M0 0h4v4z"/></g><path fill="#00f" d="M5 5h4v4z"/></svg>',
				opacity: 0.2,
			},
			{
				svg: '<svg viewBox="0 0 24 24"><g transform="scale(2)" opacity=".5"><rect fill="#f00" fill-opacity=".4" x="1" y="2" width="3" height="4"/></g><path fill="#00f" d="M5 5h4v4z"/></svg>',
				opacity: 0.2,
			},
		];

		for (const { svg, opacity } of cases) {
			const result = prepare(svg);
			expect(result.status).toBe("ok");
			if (result.status !== "ok") continue;
			const parsed = parseXml(result.svg);
			expect(parsed.kind).toBe("ok");
			if (parsed.kind !== "ok") continue;
			const [translucent, opaque] = parsed.root.children;
			expect(
				translucent?.attributes.find(({ name }) => name === "opacity")?.value,
			).toBe(String(opacity));
			expect(opaque?.attributes.some(({ name }) => name === "opacity")).toBe(
				false,
			);
			if (svg.includes("<rect")) expect(translucent?.name).toBe("path");
		}
	});

	it("compone transformaciones SVG de dentro hacia fuera con coordenadas exactas", () => {
		const prepare = (svg: string) => {
			const result = prepareBrand(
				{ name: "Shape", simpleIcons: null, logos: "shape" },
				[],
				[
					{
						name: "Shape",
						shortname: "shape",
						files: ["shape-icon.svg"],
						svgs: { "shape-icon.svg": svg },
					},
				],
			).color;
			if (result.status !== "ok") throw new Error(JSON.stringify(result));
			const d = result.svg.match(/<path\b[^>]*\bd="([^"]*)"/)?.[1];
			if (!d) throw new Error(`No se encontró d: ${result.svg}`);
			return svgpath(d).abs().round(6).toString();
		};

		expect(
			prepare(
				'<svg viewBox="0 0 24 24"><g transform="translate(10 0)"><path transform="scale(2)" fill="#f00" d="M1 0h1v1z"/></g></svg>',
			),
		).toBe("M12 0H14V2Z");
		expect(
			prepare(
				'<svg viewBox="0 0 24 24"><g transform="scale(2)"><g transform="translate(1 0)"><path fill="#f00" d="M0 0h1v1z"/></g></g></svg>',
			),
		).toBe("M2 0H4V2Z");
		expect(
			prepare(
				'<svg viewBox="0 0 24 24"><path transform="translate(10 0) scale(2)" fill="#f00" d="M1 0h1v1z"/></svg>',
			),
		).toBe("M12 0H14V2Z");
		expect(
			prepare(
				'<svg viewBox="0 0 24 24"><path transform="rotate(90)" fill="#f00" d="M1 0h1v1z"/></svg>',
			),
		).toBe("M0 1L0 2-1 2Z");
		expect(
			prepare(
				'<svg viewBox="0 0 24 24"><rect transform="translate(5 5)" fill="#f00" x="0" y="0" width="10" height="4" rx="2"/></svg>',
			),
		).toBe(
			"M7 5H13A2 2 0 0 1 15 7V7A2 2 0 0 1 13 9H7A2 2 0 0 1 5 7V7A2 2 0 0 1 7 5Z",
		);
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
		expect(separated.details).toContain("Los iconos solo llevan formas");
		expect(separated.details).toContain("<mask>");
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
