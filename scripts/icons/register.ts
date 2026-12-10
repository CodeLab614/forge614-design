import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { type IconAttribution, serializeAttribution } from "./attribution.ts";
import {
	ICON_CATEGORIES,
	type IconCategory,
	serializeIconMetadata,
} from "./category.ts";
import {
	componentName,
	ICONS_PACKAGE_DIR,
	ICONS_SOURCE_DIR,
	iconSourcePath,
	type Variant,
} from "./contract.ts";
import { type GeneratedIcon, generateArtifacts } from "./generate.ts";
import { normalizeIconName } from "./naming.ts";
import { type NormalizedIcon, parseIconSource } from "./normalize.ts";
import { discoverIcons, type RegistryProblem } from "./registry.ts";

export interface RegisterRequest {
	readonly name: string;
	readonly slug?: string;
	readonly variant: Variant;
	readonly svg: string;
	readonly attribution?: IconAttribution;
	readonly category?: string;
}
export interface PlannedWrite {
	readonly path: string;
	readonly content: string;
}
export interface RegistrationPlan {
	readonly name: string;
	readonly slug: string;
	readonly variant: Variant;
	readonly writes: readonly PlannedWrite[];
}
export type PlanResult =
	| { readonly kind: "ok"; readonly plan: RegistrationPlan }
	| { readonly kind: "error"; readonly problems: readonly RegistryProblem[] };

export function normalizeRegistry(root = "."): {
	readonly icons: readonly GeneratedIcon[];
	readonly attributions: ReturnType<typeof discoverIcons>["attributions"];
	readonly problems: readonly RegistryProblem[];
} {
	const discovered = discoverIcons(root);
	const problems = [...discovered.problems];
	const icons: GeneratedIcon[] = [];
	for (const registered of discovered.icons) {
		const parsed = parseIconSource(registered.svg, registered.variant);
		if (parsed.kind === "error") {
			for (const message of parsed.problems)
				problems.push({ scope: registered.sourcePath, message });
			continue;
		}
		icons.push({
			name: registered.name,
			slug: registered.slug,
			variant: registered.variant,
			icon: parsed.icon,
			attribution: registered.attribution,
			category: registered.category,
		});
	}
	return { icons, attributions: discovered.attributions, problems };
}

export function serializeSvg(icon: NormalizedIcon): string {
	if (icon.variant === "Color") {
		const colorAttrs = (
			shape: (typeof icon.geometry.shapes)[number],
		): string => {
			const { fill, tag, opacity, ...geometry } = shape;
			const attrs = Object.entries(geometry).map(
				([key, value]) => `${key}="${value}"`,
			);
			const fillValue =
				typeof fill === "string" ? fill : `url(#${fill.gradient})`;
			attrs.push(`fill="${fillValue}"`);
			if (opacity !== undefined) attrs.push(`opacity="${opacity}"`);
			return `  <${tag} ${attrs.join(" ")}/>`;
		};
		const gradients = icon.geometry.gradients ?? [];
		const serializedGradients = gradients.map((gradient) => {
			const tag =
				gradient.type === "linear" ? "linearGradient" : "radialGradient";
			const attrs: [string, string | undefined][] = [
				["id", gradient.id],
				["gradientUnits", gradient.units],
				["gradientTransform", gradient.transform],
				...(gradient.type === "linear"
					? ([
							["x1", gradient.x1],
							["y1", gradient.y1],
							["x2", gradient.x2],
							["y2", gradient.y2],
						] as [string, string | undefined][])
					: ([
							["cx", gradient.cx],
							["cy", gradient.cy],
							["r", gradient.r],
							["fx", gradient.fx],
							["fy", gradient.fy],
						] as [string, string | undefined][])),
			];
			const attributes = attrs
				.filter(([, value]) => value !== undefined)
				.map(([name, value]) => `${name}="${value}"`)
				.join(" ");
			const stops = gradient.stops.map(
				(stop) =>
					`    <stop offset="${stop.offset}" stop-color="${stop.color}"${stop.opacity === undefined ? "" : ` stop-opacity="${stop.opacity}"`}/>`,
			);
			return `  <${tag} ${attributes}>\n${stops.join("\n")}\n  </${tag}>`;
		});
		return [
			`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${icon.geometry.viewBox}">`,
			...(serializedGradients.length
				? ["  <defs>", ...serializedGradients, "  </defs>"]
				: []),
			...icon.geometry.shapes.map(colorAttrs),
			"</svg>",
			"",
		].join("\n");
	}
	const primary =
		icon.variant === "Fill" ||
		icon.variant === "Mono" ||
		icon.variant === "Outline"
			? icon.color
			: icon.primaryColor;
	const secondary =
		icon.variant === "Fill" ||
		icon.variant === "Mono" ||
		icon.variant === "Outline"
			? icon.color
			: icon.secondaryColor;
	const attrs = (shape: (typeof icon.geometry.shapes)[number]): string => {
		const geometry: Record<string, string> = {};
		for (const key of [
			"d",
			"cx",
			"cy",
			"r",
			"rx",
			"ry",
			"x",
			"y",
			"width",
			"height",
			"x1",
			"y1",
			"x2",
			"y2",
			"points",
		] as const) {
			if (key in shape) geometry[key] = String(Reflect.get(shape, key));
		}
		const paint = shape.paint;
		const values = Object.entries(geometry).map(
			([key, value]) => `${key}="${value}"`,
		);
		values.push(
			`fill="${paint.fill === "none" ? "none" : paint.fill === "primary" ? primary : secondary}"`,
		);
		if (paint.stroke !== "none")
			values.push(
				`stroke="${paint.stroke === "primary" ? primary : secondary}"`,
			);
		if ("strokeWidth" in icon && paint.stroke !== "none")
			values.push(`stroke-width="${icon.strokeWidth}"`);
		for (const [key, value] of [
			["fill-rule", paint.fillRule],
			["clip-rule", paint.clipRule],
			["stroke-linecap", paint.strokeLinecap],
			["stroke-linejoin", paint.strokeLinejoin],
		] as const)
			if (value) values.push(`${key}="${value}"`);
		return `  <${shape.tag} ${values.join(" ")}/>`;
	};
	return [
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${icon.geometry.viewBox}">`,
		...icon.geometry.shapes.map(attrs),
		"</svg>",
		"",
	].join("\n");
}
function sameAttribution(a: IconAttribution, b: IconAttribution): boolean {
	return serializeAttribution(a) === serializeAttribution(b);
}

export function planRegistration(
	request: RegisterRequest,
	root = ".",
): PlanResult {
	const name = normalizeIconName(request.name);
	if (name.kind === "error")
		return {
			kind: "error",
			problems: [{ scope: "nombre", message: name.problem }],
		};
	const slug = request.slug ?? name.slug;
	if (slug === undefined)
		return {
			kind: "error",
			problems: [
				{
					scope: "slug",
					message: `"${name.name}" lleva mayúsculas seguidas; indica --slug explícitamente`,
				},
			],
		};
	if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
		return {
			kind: "error",
			problems: [
				{
					scope: "slug",
					message: `"${slug}" no es válido: se espera kebab-case en minúsculas`,
				},
			],
		};
	const existing = normalizeRegistry(root);
	if (existing.problems.length)
		return { kind: "error", problems: existing.problems };
	const slugOwner = existing.icons.find((icon) => icon.slug === slug);
	if (slugOwner && slugOwner.name !== name.name)
		return {
			kind: "error",
			problems: [
				{
					scope: slug,
					message: `el slug ya pertenece a otro icono: ${slugOwner.name}`,
				},
			],
		};
	const namedIcon = existing.icons.find((icon) => icon.name === name.name);
	if (namedIcon && namedIcon.slug !== slug)
		return {
			kind: "error",
			problems: [
				{
					scope: slug,
					message: `el slug debe coincidir con el ya registrado: ${namedIcon.slug}`,
				},
			],
		};
	/*
	 * Registrar el mismo nombre y variante dos veces falla. Un `--force` convertiría «este icono ya
	 * existe» en un aviso que se ignora, y luego sobrescribir el icono equivocado sería fácil. Para
	 * cambiarlo se borra su SVG y se vuelve a registrar: son dos actos deliberados en lugar de un flag.
	 */
	if (
		existing.icons.some(
			(icon) => icon.slug === slug && icon.variant === request.variant,
		)
	)
		return {
			kind: "error",
			problems: [
				{
					scope: iconSourcePath(slug, request.variant),
					message:
						`${componentName(name.name, request.variant)} ya está registrado. ` +
						"Para cambiarlo, borra su SVG y vuelve a registrarlo: no hay `--force`",
				},
			],
		};
	const sameIcon = existing.icons.find((icon) => icon.slug === slug);
	const attributionRecord = existing.attributions.find(
		(entry) => entry.slug === slug,
	);
	const reusableAttribution =
		sameIcon?.attribution ?? attributionRecord?.attribution;
	const reusableCategory =
		sameIcon?.category ??
		existing.attributions.find((entry) => entry.slug === slug)?.category;
	let category: IconCategory | undefined = reusableCategory;
	if (request.category !== undefined) {
		if (!(ICON_CATEGORIES as readonly string[]).includes(request.category))
			return {
				kind: "error",
				problems: [
					{
						scope: "categoría",
						message: `categoría inválida: ${request.category}. Categorías válidas: ${ICON_CATEGORIES.join(", ")}`,
					},
				],
			};
		const requestedCategory = request.category as IconCategory;
		if (
			reusableCategory !== undefined &&
			reusableCategory !== requestedCategory
		)
			return {
				kind: "error",
				problems: [
					{
						scope: `${ICONS_SOURCE_DIR}/${slug}/meta.json`,
						message: `la categoría no coincide con la registrada: ${slug} es "${reusableCategory}" y se pidió "${requestedCategory}"`,
					},
				],
			};
		category = requestedCategory;
	}
	if (category === undefined)
		return {
			kind: "error",
			problems: [
				{
					scope: "categoría",
					message: `la primera variante requiere --category. Categorías válidas: ${ICON_CATEGORIES.join(", ")}`,
				},
			],
		};
	let attribution = request.attribution;
	const variantAttributions = { ...attributionRecord?.variants };
	const isBrand = category === "brands";
	const isBrandVariant =
		request.variant === "Mono" || request.variant === "Color";
	if (isBrand !== isBrandVariant)
		return {
			kind: "error",
			problems: [
				{
					scope: "variante",
					message: isBrand
						? "la categoría brands admite: mono, color; las demás categorías admiten: fill, outline, duo-tone, duo-tone-outline"
						: "esta categoría admite: fill, outline, duo-tone, duo-tone-outline; brands admite: mono, color",
				},
			],
		};
	if (reusableAttribution) {
		attribution = reusableAttribution;
		if (
			request.attribution &&
			!sameAttribution(request.attribution, reusableAttribution) &&
			!isBrandVariant
		)
			return {
				kind: "error",
				problems: [
					{
						scope: `${ICONS_SOURCE_DIR}/${slug}/attribution.json`,
						message: "la atribución no coincide con la registrada",
					},
				],
			};
		if (
			request.attribution &&
			!sameAttribution(request.attribution, reusableAttribution)
		)
			variantAttributions[request.variant] = request.attribution;
	} else if (!attribution)
		return {
			kind: "error",
			problems: [
				{
					scope: "atribución",
					message:
						"la primera variante requiere atribución: source, author, license y url",
				},
			],
		};
	const normalized = parseIconSource(request.svg, request.variant);
	if (normalized.kind === "error")
		return {
			kind: "error",
			problems: normalized.problems.map((message) => ({
				scope: "SVG",
				message,
			})),
		};
	const effectiveIconAttribution =
		variantAttributions[request.variant] ?? attribution;
	const icon: GeneratedIcon = {
		name: name.name,
		slug,
		variant: request.variant,
		icon: normalized.icon,
		attribution: effectiveIconAttribution,
		category,
	};
	const svg = serializeSvg(normalized.icon);
	const parsedAgain = parseIconSource(svg, request.variant);
	if (
		parsedAgain.kind === "error" ||
		JSON.stringify(parsedAgain.icon) !== JSON.stringify(normalized.icon)
	)
		return {
			kind: "error",
			problems: [
				{
					scope: "SVG canónico",
					message:
						"el SVG normalizado no conserva la geometría; no se registra nada",
				},
			],
		};
	const all = [...existing.icons, icon];
	const writes: PlannedWrite[] = [];
	if (
		!reusableAttribution ||
		Object.keys(variantAttributions).length !==
			Object.keys(attributionRecord?.variants ?? {}).length
	)
		writes.push({
			path: `${ICONS_SOURCE_DIR}/${slug}/attribution.json`,
			content: serializeAttribution(attribution, variantAttributions),
		});
	if (reusableCategory === undefined)
		writes.push({
			path: `${ICONS_SOURCE_DIR}/${slug}/meta.json`,
			content: serializeIconMetadata(category, name.name),
		});
	writes.push(
		{ path: iconSourcePath(slug, request.variant), content: svg },
		...generateArtifacts(all),
	);
	return {
		kind: "ok",
		plan: {
			name: name.name,
			slug,
			variant: request.variant,
			writes,
		},
	};
}

export type ApplyResult =
	| { readonly kind: "ok" }
	| { readonly kind: "error"; readonly problems: readonly RegistryProblem[] };
export function verifyRegistry(root = "."): readonly RegistryProblem[] {
	const { icons, problems } = normalizeRegistry(root);
	if (problems.length) return problems;
	const expected = generateArtifacts(icons);
	const errors: RegistryProblem[] = [];
	for (const artifact of expected) {
		const full = join(root, artifact.path);
		if (!existsSync(full))
			errors.push({
				scope: artifact.path,
				message: "no existe: artefacto generado ausente",
			});
		else if (!statSync(full).isFile())
			errors.push({
				scope: artifact.path,
				message: "no coincide con el archivo generado esperado",
			});
		else if (readFileSync(full, "utf8") !== artifact.content)
			errors.push({
				scope: artifact.path,
				message: "no coincide con el registro",
			});
	}
	const expectedPaths = new Set(expected.map((entry) => entry.path));
	for (const platform of ["web", "native"] as const) {
		const directory = join(root, ICONS_PACKAGE_DIR, "src/generated", platform);
		if (!existsSync(directory)) continue;
		for (const file of readdirSync(directory)) {
			if (file === "index.ts") continue;
			const path = `${ICONS_PACKAGE_DIR}/src/generated/${platform}/${file}`;
			if (!expectedPaths.has(path))
				errors.push({
					scope: path,
					message: "archivo o directorio generado sobrante",
				});
		}
	}
	return errors;
}

export function applyRegistration(
	plan: RegistrationPlan,
	root = ".",
): ApplyResult {
	const backups = new Map<string, string | undefined>();
	const createdDirectories = new Set<string>();
	try {
		for (const write of plan.writes) {
			const full = join(root, write.path);
			if (!backups.has(write.path))
				backups.set(
					write.path,
					existsSync(full) ? readFileSync(full, "utf8") : undefined,
				);
			let directory = dirname(full);
			while (!existsSync(directory)) {
				createdDirectories.add(directory);
				const parent = dirname(directory);
				if (parent === directory) break;
				directory = parent;
			}
			mkdirSync(dirname(full), { recursive: true });
			writeFileSync(full, write.content, "utf8");
		}
		const problems = verifyRegistry(root);
		if (problems.length)
			throw new Error(
				problems
					.map((problem) => `${problem.scope}: ${problem.message}`)
					.join("; "),
			);
		return { kind: "ok" };
	} catch (error) {
		for (const [path, content] of [...backups].reverse()) {
			const full = join(root, path);
			try {
				if (content === undefined) rmSync(full, { force: true });
				else {
					mkdirSync(dirname(full), { recursive: true });
					writeFileSync(full, content, "utf8");
				}
			} catch {
				/* intenta restaurar los demás ficheros */
			}
		}
		for (const directory of [...createdDirectories].sort(
			(a, b) => b.length - a.length,
		)) {
			try {
				rmSync(directory, { recursive: true, force: true });
			} catch {
				/* continúa con los demás directorios */
			}
		}
		return {
			kind: "error",
			problems: [
				{
					scope: "escritura",
					message: error instanceof Error ? error.message : String(error),
				},
			],
		};
	}
}
