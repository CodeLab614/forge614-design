import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { type ProbeResult, probeRun } from "../../probes/run.ts";
import { parseIconSource } from "../normalize.ts";
import { VALID_DUOTONE, VALID_FILL, VALID_OUTLINE } from "./fixtures.ts";

interface RenderedNode {
	readonly type: string;
	readonly props: Readonly<Record<string, unknown>>;
	readonly children: readonly RenderedNode[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function toNode(value: unknown): RenderedNode | undefined {
	if (
		!isRecord(value) ||
		typeof value.type !== "string" ||
		!isRecord(value.props)
	)
		return undefined;
	const rawChildren = value.props.children;
	const children: RenderedNode[] = [];
	for (const child of Array.isArray(rawChildren)
		? rawChildren
		: [rawChildren]) {
		const node = toNode(child);
		if (node) children.push(node);
	}
	return { type: value.type, props: value.props, children };
}

type IconFactoryModule = Readonly<Record<string, unknown>>;

async function loadFactory(
	platform: "web" | "native",
): Promise<IconFactoryModule | undefined> {
	const specifier = pathToFileURL(
		resolve(`packages/icons/src/${platform}/factory.tsx`),
	).href;
	const loaded: unknown = await import(specifier);
	return isRecord(loaded) ? loaded : undefined;
}

async function loadBarrel(
	platform: "web" | "native",
): Promise<IconFactoryModule | undefined> {
	const specifier = pathToFileURL(
		resolve(`packages/icons/src/${platform}/index.ts`),
	).href;
	const loaded: unknown = await import(specifier);
	return isRecord(loaded) ? loaded : undefined;
}

function fixtureSources() {
	const fill = parseIconSource(VALID_FILL, "Fill");
	const outline = parseIconSource(VALID_OUTLINE, "Outline");
	const duotone = parseIconSource(VALID_DUOTONE, "DuoTone");
	if (
		fill.kind !== "ok" ||
		fill.icon.variant !== "Fill" ||
		outline.kind !== "ok" ||
		outline.icon.variant !== "Outline" ||
		!("strokeWidth" in outline.icon) ||
		duotone.kind !== "ok" ||
		duotone.icon.variant !== "DuoTone"
	)
		return undefined;
	return { fill: fill.icon, outline: outline.icon, duotone: duotone.icon };
}

function createComponent(
	module: IconFactoryModule,
	factoryName: string,
	name: string,
	source: unknown,
): unknown {
	const factory = module[factoryName];
	return typeof factory === "function"
		? Reflect.apply(factory, undefined, [name, source])
		: undefined;
}

function render(
	component: unknown,
	props: Readonly<Record<string, unknown>> = {},
): RenderedNode | undefined {
	return typeof component === "function"
		? toNode(Reflect.apply(component, undefined, [props]))
		: undefined;
}

function components(
	module: IconFactoryModule,
	sources: NonNullable<ReturnType<typeof fixtureSources>>,
) {
	return {
		fill: createComponent(module, "createFillIcon", "ProbeFill", sources.fill),
		outline: createComponent(
			module,
			"createOutlineIcon",
			"ProbeOutline",
			sources.outline,
		),
		duotone: createComponent(
			module,
			"createDuoToneIcon",
			"ProbeDuoTone",
			sources.duotone,
		),
	};
}

export async function probeWebRender(): Promise<ProbeResult> {
	const run = probeRun("render Web");
	const source = fixtureSources();
	const module = await loadFactory("web");
	if (!source || !module) {
		run.check(false, "no se pudieron cargar las fixtures o la fábrica Web");
		return run.result();
	}
	const icons = components(module, source);
	const fill = render(icons.fill);
	const duo = render(icons.duotone);
	run.equal(fill?.type, "svg", "Fill produce un svg");
	run.equal(
		fill?.children[0]?.props.fill,
		"currentColor",
		"Fill usa currentColor por defecto",
	);
	run.equal(
		duo?.children[0]?.props.fill,
		"var(--icon-secondary, color-mix(in srgb, currentColor 38%, transparent))",
		"DuoTone usa el tono suave en la forma clara",
	);
	run.equal(
		duo?.children[1]?.props.fill,
		"currentColor",
		"DuoTone usa currentColor en la forma oscura",
	);
	const passed = render(icons.fill, {
		className: "probe-icon",
		viewBox: "1 2 3 4",
		"aria-hidden": false,
	});
	run.equal(passed?.props.className, "probe-icon", "className llega al svg");
	run.equal(
		passed?.props.viewBox,
		"0 0 24 24",
		"viewBox fijo prevalece sobre props",
	);
	run.equal(
		passed?.props["aria-hidden"],
		true,
		"aria-hidden fijo prevalece en icono decorativo",
	);
	const labelled = render(icons.fill, {
		label: "Usuarios",
		"aria-hidden": false,
	});
	run.deepEqual(
		{
			role: labelled?.props.role,
			label: labelled?.props["aria-label"],
			hidden: labelled?.props["aria-hidden"],
			focusable: labelled?.props.focusable,
		},
		{ role: "img", label: "Usuarios", hidden: undefined, focusable: false },
		"label anuncia el icono con atributos web exactos",
	);
	const whitespace = render(icons.fill, { label: "  " });
	run.deepEqual(
		{
			role: whitespace?.props.role,
			label: whitespace?.props["aria-label"],
			hidden: whitespace?.props["aria-hidden"],
			focusable: whitespace?.props.focusable,
		},
		{ role: undefined, label: undefined, hidden: true, focusable: false },
		"label en blanco deja el icono decorativo en Web",
	);
	return run.result();
}

const NATIVE_PRIMITIVES = [
	"Svg",
	"Defs",
	"Path",
	"Circle",
	"Ellipse",
	"Rect",
	"Line",
	"Polyline",
	"Polygon",
	"LinearGradient",
	"RadialGradient",
	"Stop",
] as const;

export async function probeNativeRender(): Promise<ProbeResult> {
	const run = probeRun("render React Native");
	const source = fixtureSources();
	if (!source) {
		run.check(false, "las fixtures no se pudieron normalizar");
		return run.result();
	}
	const contents = NATIVE_PRIMITIVES.map(
		(name) => `export const ${name} = ${JSON.stringify(name)};`,
	).join("\n");
	Bun.plugin({
		name: "forge614-design-icons-native-probe",
		setup(build) {
			build.module("react-native-svg", () => ({ loader: "js", contents }));
		},
	});
	const module = await loadFactory("native");
	if (!module) {
		run.check(false, "la fábrica React Native no se pudo importar");
		return run.result();
	}
	const icons = components(module, source);
	const fill = render(icons.fill);
	const duo = render(icons.duotone);
	run.equal(fill?.type, "Svg", "Fill produce un Svg nativo");
	run.equal(
		fill?.children[0]?.props.fill,
		"#112233",
		"Fill conserva el color del SVG fuente",
	);
	run.equal(
		duo?.children[0]?.props.fill,
		"#5a4ef6",
		"DuoTone conserva el color principal del SVG",
	);
	run.equal(
		duo?.children[1]?.props.fill,
		"#231f20",
		"DuoTone conserva el color secundario del SVG",
	);
	const labelled = render(icons.fill, { label: "Usuarios" });
	run.deepEqual(
		{
			accessible: labelled?.props.accessible,
			role: labelled?.props.accessibilityRole,
			label: labelled?.props.accessibilityLabel,
			hidden: labelled?.props.accessibilityElementsHidden,
			important: labelled?.props.importantForAccessibility,
		},
		{
			accessible: true,
			role: "image",
			label: "Usuarios",
			hidden: undefined,
			important: undefined,
		},
		"label anuncia el icono con atributos nativos exactos",
	);
	const whitespace = render(icons.fill, { label: "  " });
	run.deepEqual(
		{
			accessible: whitespace?.props.accessible,
			role: whitespace?.props.accessibilityRole,
			label: whitespace?.props.accessibilityLabel,
			hidden: whitespace?.props.accessibilityElementsHidden,
			important: whitespace?.props.importantForAccessibility,
		},
		{
			accessible: false,
			role: undefined,
			label: undefined,
			hidden: true,
			important: "no-hide-descendants",
		},
		"label en blanco deja el icono decorativo en React Native",
	);
	return run.result();
}

export async function probeSameSurface(): Promise<ProbeResult> {
	const run = probeRun("misma superficie");
	const [web, native] = await Promise.all([
		loadBarrel("web"),
		loadBarrel("native"),
	]);
	if (!web || !native) {
		run.check(
			false,
			"no se pudieron importar las fábricas de las dos plataformas",
		);
		return run.result();
	}
	const webNames = Object.keys(web).sort();
	const nativeNames = Object.keys(native).sort();
	run.deepEqual(
		nativeNames,
		webNames,
		`Web y React Native exportan los mismos nombres (${webNames.length} comparados)`,
	);
	return run.result();
}
