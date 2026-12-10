import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { effectiveAttribution } from "../../../packages/icons/src/catalog.ts";
import { serializeAttribution } from "../attribution.ts";
import { serializeIconMetadata } from "../category.ts";
import { parseIconSource } from "../normalize.ts";
import {
	applyRegistration,
	normalizeRegistry,
	planRegistration,
} from "../register.ts";
import { discoverIcons } from "../registry.ts";

const monoSvg =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#111111" d="M1 1h22v22H1z"/></svg>';
const colorSvg =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#f00" d="M1 1h10v22H1z"/><path fill="#00ff00" d="M12 1h11v22H12z"/></svg>';
const baseAttribution = {
	source: "Mono Source",
	author: "Mono Author",
	license: "CC0-1.0" as const,
	url: "https://example.com/mono",
};
const colorAttribution = {
	source: "Color Source",
	author: "Color Author",
	license: "MIT" as const,
	url: "https://example.com/color",
};

function emptyRoot(): string {
	const root = mkdtempSync(join(tmpdir(), "forge614-brand-"));
	return root;
}

describe("variantes de marca", () => {
	it("usa un slug explícito para rutas y conserva el nombre del componente", () => {
		const root = emptyRoot();
		try {
			const planned = planRegistration(
				{
					name: "GitHub",
					slug: "github",
					variant: "Mono",
					svg: monoSvg,
					attribution: baseAttribution,
					category: "brands",
				},
				root,
			);
			expect(planned.kind).toBe("ok");
			if (planned.kind !== "ok") return;
			expect(planned.plan.writes.map(({ path }) => path)).toContain(
				"packages/icons/icons/github/mono.svg",
			);
			expect(
				planned.plan.writes.find(({ path }) => path.endsWith("github-mono.ts"))
					?.content,
			).toContain("GitHubMono");
			expect(applyRegistration(planned.plan, root).kind).toBe("ok");
			expect(discoverIcons(root).icons[0]).toMatchObject({
				name: "GitHub",
				slug: "github",
			});
			const catalog = readFileSync(
				join(root, "packages/icons/src/generated/catalog.ts"),
				"utf8",
			);
			expect(catalog).toContain('"slug": "github"');
			expect(catalog).toContain('"name": "GitHub"');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("valida slugs explícitos y conserva la derivación predeterminada", () => {
		const root = emptyRoot();
		try {
			for (const slug of ["GitHub", "git_hub", "-x"])
				expect(
					planRegistration(
						{
							name: "GitHub",
							slug,
							variant: "Mono",
							svg: monoSvg,
							attribution: baseAttribution,
							category: "brands",
						},
						root,
					).kind,
				).toBe("error");
			const arrow = planRegistration(
				{
					name: "ArrowDown",
					variant: "Fill",
					svg: monoSvg,
					attribution: baseAttribution,
					category: "arrows",
				},
				root,
			);
			expect(arrow.kind === "ok" ? arrow.plan.slug : "").toBe("arrow-down");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rechaza colisiones de slug y slugs distintos entre variantes", () => {
		const root = emptyRoot();
		try {
			const first = planRegistration(
				{
					name: "GitHub",
					slug: "github",
					variant: "Mono",
					svg: monoSvg,
					attribution: baseAttribution,
					category: "brands",
				},
				root,
			);
			expect(first.kind).toBe("ok");
			if (first.kind !== "ok") return;
			expect(applyRegistration(first.plan, root).kind).toBe("ok");
			expect(
				planRegistration(
					{
						name: "OtherBrand",
						slug: "github",
						variant: "Mono",
						svg: monoSvg,
						attribution: baseAttribution,
						category: "brands",
					},
					root,
				).kind,
			).toBe("error");
			expect(
				planRegistration(
					{
						name: "GitHub",
						slug: "git-hub",
						variant: "Color",
						svg: colorSvg,
						attribution: colorAttribution,
						category: "brands",
					},
					root,
				).kind,
			).toBe("error");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("normaliza colores hex fijos y rechaza efectos no admitidos", () => {
		const normalized = parseIconSource(colorSvg, "Color");
		expect(normalized.kind).toBe("ok");
		if (normalized.kind === "ok" && normalized.icon.variant === "Color") {
			expect(
				normalized.icon.geometry.shapes.map((shape) => shape.fill),
			).toEqual(["#ff0000", "#00ff00"]);
		}
		for (const [feature, svg] of [
			[
				"linearGradient",
				colorSvg.replace("<path", '<defs><linearGradient id="g"/></defs><path'),
			],
			["currentColor", colorSvg.replace("#f00", "currentColor")],
			["stroke", colorSvg.replace("<path", '<path stroke="#000"')],
			["hexadecimal", colorSvg.replace("#f00", "red")],
		]) {
			const result = parseIconSource(svg ?? "", "Color");
			expect(result.kind, feature).toBe("error");
			expect(
				result.kind === "error" ? result.problems.join(" ") : "",
			).toContain(feature);
		}
		const translucent = parseIconSource(
			colorSvg.replace("<path", '<path fill-opacity=".5"'),
			"Color",
		);
		expect(translucent.kind).toBe("ok");
		if (translucent.kind === "ok" && translucent.icon.variant === "Color")
			expect(translucent.icon.geometry.shapes[0]?.opacity).toBe(0.5);
		const outOfRange = parseIconSource(
			colorSvg.replace("<path", '<path opacity="2"'),
			"Color",
		);
		expect(outOfRange.kind).toBe("error");
		expect(
			parseIconSource(colorSvg.replace("<path", '<path opacity=".5"'), "Mono")
				.kind,
		).toBe("error");
	});

	it("registra degradados lineales y radiales solo en Color", () => {
		const svg = `<svg viewBox="0 0 24 24"><defs><linearGradient id="linear" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="rgba(255,0,0,.5)"/><stop offset=".5" stop-color="#ff000080"/><stop offset="1" stop-color="#00f" stop-opacity=".5"/></linearGradient><radialGradient id="radial" cx=".5" cy=".5" r=".5" gradientUnits="userSpaceOnUse" gradientTransform="translate(1 2)"><stop offset="0%" stop-color="#fff"/><stop offset="100%" stop-color="#000"/></radialGradient></defs><path fill="url(#linear)" d="M0 0h12v12z"/><circle fill="url(#radial)" cx="18" cy="18" r="5"/></svg>`;
		const parsed = parseIconSource(svg, "Color");
		expect(parsed.kind, JSON.stringify(parsed)).toBe("ok");
		if (parsed.kind !== "ok" || parsed.icon.variant !== "Color") return;
		const gradients = parsed.icon.geometry.gradients ?? [];
		expect(gradients).toHaveLength(2);
		expect(gradients[0]?.stops[0]?.color).toBe("#ff0000");
		expect(gradients[0]?.stops[0]?.opacity).toBe(0.5);
		expect(gradients[0]?.stops[1]?.opacity).toBeCloseTo(0.502, 3);
		expect(parsed.icon.geometry.shapes[0]?.fill).toEqual({
			gradient: "linear",
		});
		expect(parseIconSource(svg, "Mono").kind).toBe("error");
		const root = emptyRoot();
		try {
			const plan = planRegistration(
				{
					name: "GradientBrand",
					variant: "Color",
					svg,
					category: "brands",
					attribution: colorAttribution,
				},
				root,
			);
			expect(plan.kind).toBe("ok");
			if (plan.kind === "ok") {
				const generated = plan.plan.writes.find((file) =>
					file.path.endsWith("gradient-brand-color.ts"),
				);
				expect(generated?.content).toContain('"type": "linear"');
				expect(generated?.content).toContain('"type": "radial"');
			}
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rechaza recursos y spreadMethod fuera de pad en Color", () => {
		const invalid = [
			'<defs><linearGradient id="g" spreadMethod="reflect"><stop offset="0" stop-color="#000"/></linearGradient></defs>',
			'<mask id="m"/>',
			'<filter id="f"/>',
			'<use href="#x"/>',
			'<pattern id="p"/>',
		];
		for (const content of invalid) {
			const result = parseIconSource(
				`<svg viewBox="0 0 24 24">${content}<path fill="#f00" d="M0 0h1v1z"/></svg>`,
				"Color",
			);
			expect(result.kind, content).toBe("error");
		}
	});

	it("registra Mono y Color con atribución específica y catálogo discriminado", () => {
		const root = emptyRoot();
		try {
			for (const request of [
				{
					variant: "Mono" as const,
					svg: monoSvg,
					attribution: baseAttribution,
				},
				{
					variant: "Color" as const,
					svg: colorSvg,
					attribution: colorAttribution,
				},
			]) {
				const plan = planRegistration(
					{ name: "BrandProbe", category: "brands", ...request },
					root,
				);
				expect(plan.kind, JSON.stringify(plan)).toBe("ok");
				if (plan.kind === "ok")
					expect(applyRegistration(plan.plan, root).kind).toBe("ok");
			}
			const discovered = discoverIcons(root);
			expect(discovered.problems).toEqual([]);
			const color = discovered.icons.find((entry) => entry.variant === "Color");
			expect(color?.attribution).toEqual(colorAttribution);
			const catalog = JSON.parse(
				readFileSync(
					join(root, "packages/icons/src/generated/catalog.ts"),
					"utf8",
				).match(/= ([\s\S]*);\n?$/)?.[1] ?? "[]",
			);
			expect(catalog[0]).toMatchObject({
				category: "brands",
				variants: ["Mono", "Color"],
			});
			expect(effectiveAttribution(catalog[0], "Color")).toEqual(
				colorAttribution,
			);
			const colorArtifact = readFileSync(
				join(root, "packages/icons/src/generated/web/brand-probe-color.ts"),
				"utf8",
			);
			expect(colorArtifact).toContain("createColorIcon");
			expect(colorArtifact).toContain("#ff0000");
			expect(colorArtifact.split("\n")[1]).toContain("Color Source");
			expect(
				readFileSync(
					join(root, "packages/icons/icons/brand-probe/attribution.json"),
					"utf8",
				),
			).toContain('"color"');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("valida categoría, variante y mapa de atribución en el registro", () => {
		const root = emptyRoot();
		try {
			const plan = planRegistration(
				{
					name: "BrandProbe",
					category: "brands",
					variant: "Mono",
					svg: monoSvg,
					attribution: baseAttribution,
				},
				root,
			);
			expect(plan.kind).toBe("ok");
			if (plan.kind !== "ok") return;
			expect(applyRegistration(plan.plan, root).kind).toBe("ok");
			const metaPath = join(root, "packages/icons/icons/brand-probe/meta.json");
			writeFileSync(metaPath, serializeIconMetadata("actions"));
			expect(
				discoverIcons(root)
					.problems.map(({ message }) => message)
					.join(" "),
			).toContain("categoría");
			writeFileSync(metaPath, serializeIconMetadata("brands"));
			const attributionPath = join(
				root,
				"packages/icons/icons/brand-probe/attribution.json",
			);
			writeFileSync(
				attributionPath,
				`${JSON.stringify(
					{ ...baseAttribution, variants: { color: colorAttribution } },
					null,
					2,
				)}\n`,
			);
			expect(
				discoverIcons(root)
					.problems.map(({ message }) => message)
					.join(" "),
			).toContain("variants.color");
			writeFileSync(attributionPath, serializeAttribution(baseAttribution));
			const colorPlan = planRegistration(
				{
					name: "BrandProbe",
					variant: "Color",
					svg: colorSvg,
					attribution: colorAttribution,
				},
				root,
			);
			expect(colorPlan.kind).toBe("ok");
			if (colorPlan.kind !== "ok") return;
			expect(applyRegistration(colorPlan.plan, root).kind).toBe("ok");
			writeFileSync(
				join(root, "packages/icons/icons/brand-probe/color.svg"),
				colorSvg.replace("#f00", "currentColor"),
			);
			expect(
				normalizeRegistry(root)
					.problems.map(({ message }) => message)
					.join(" "),
			).toContain("currentColor");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("impide mezclar variantes de marca y de dibujo con categorías", () => {
		const root = emptyRoot();
		try {
			const colorOnActions = planRegistration(
				{
					name: "WrongBrand",
					category: "actions",
					variant: "Color",
					svg: colorSvg,
					attribution: baseAttribution,
				},
				root,
			);
			expect(colorOnActions.kind).toBe("error");
			if (colorOnActions.kind === "error")
				expect(
					colorOnActions.problems.map((problem) => problem.message).join(" "),
				).toContain("mono, color");
			const fillOnBrands = planRegistration(
				{
					name: "WrongIcon",
					category: "brands",
					variant: "Fill",
					svg: monoSvg,
					attribution: baseAttribution,
				},
				root,
			);
			expect(fillOnBrands.kind).toBe("error");
			if (fillOnBrands.kind === "error")
				expect(
					fillOnBrands.problems.map((problem) => problem.message).join(" "),
				).toContain("fill, outline, duo-tone, duo-tone-outline");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
