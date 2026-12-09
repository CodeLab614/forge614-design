import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type {
	ExpandedOutlineIconProps,
	OutlineIconProps,
} from "../../../packages/icons/src/contract.ts";
import type {
	IconComponent,
	OutlineIconFactory,
} from "../../../packages/icons/src/factory-core.ts";
import type {
	ExpandedOutlineIconSource,
	StrokedOutlineIconSource,
} from "../../../packages/icons/src/geometry.ts";
import { type ProbeResult, probeRun } from "../../probes/run.ts";
import { parseIconSource } from "../normalize.ts";
import { mutateIcon } from "./color-opacity.ts";

const PATH = '<path d="M1 1h8v8H1Z"';
const OTHER_PATH = '<path d="M1 1h7v8H1Z"';
const svg = (...shapes: string[]): string =>
	`<svg viewBox="0 0 12 12">${shapes.join("")}</svg>`;
const EXPANDED = svg(`${PATH} fill="#111111"/>`);
const STROKED = svg(`${PATH} fill="none" stroke="#111111" stroke-width="2"/>`);
const MIXED = svg(
	`${PATH} fill="#111111"/>`,
	`${OTHER_PATH} fill="none" stroke="#111111"/>`,
);
const TWO_COLORS = svg(
	`${PATH} fill="#111111"/>`,
	`${OTHER_PATH} fill="#222222"/>`,
);
const OPACITY = svg(`${PATH} fill="#111111" opacity=".4"/>`);

type HasStrokeWidth<Props> = "strokeWidth" extends keyof Props ? true : false;
type PlatformOutlineFactory = {
	(
		displayName: string,
		source: StrokedOutlineIconSource,
	): IconComponent<OutlineIconProps, unknown>;
	(
		displayName: string,
		source: ExpandedOutlineIconSource,
	): IconComponent<ExpandedOutlineIconProps, unknown>;
};

export async function probeExpandedOutline(): Promise<ProbeResult> {
	const run = probeRun("Outline de trazo y línea expandida");
	const expanded = parseIconSource(EXPANDED, "Outline");
	const stroked = parseIconSource(STROKED, "Outline");
	run.check(
		expanded.kind === "ok",
		"Outline de formas rellenas se acepta como línea expandida",
	);
	if (expanded.kind === "ok" && expanded.icon.variant === "Outline") {
		run.check(
			!("strokeWidth" in expanded.icon),
			"línea expandida no guarda strokeWidth",
		);
		run.equal(
			expanded.icon.geometry.shapes[0]?.paint.fill,
			"primary",
			"la forma expandida conserva relleno",
		);
	}
	run.check(stroked.kind === "ok", "Outline dibujado con trazo se acepta");
	if (
		stroked.kind === "ok" &&
		stroked.icon.variant === "Outline" &&
		"strokeWidth" in stroked.icon
	) {
		run.equal(
			stroked.icon.strokeWidth,
			2,
			"Outline de trazo conserva el grosor fuente",
		);
		run.equal(
			stroked.icon.geometry.shapes[0]?.paint.stroke,
			"primary",
			"el trazo conserva el color",
		);
	}
	const expandedAcceptsStrokeWidth: HasStrokeWidth<ExpandedOutlineIconProps> = false;
	const strokedAcceptsStrokeWidth: HasStrokeWidth<OutlineIconProps> = true;
	run.equal(
		expandedAcceptsStrokeWidth,
		false,
		"componente expandido no publica strokeWidth",
	);
	run.equal(
		strokedAcceptsStrokeWidth,
		true,
		"componente de trazo publica strokeWidth",
	);
	const factoryType: PlatformOutlineFactory extends OutlineIconFactory<unknown>
		? true
		: false = true;
	run.equal(
		factoryType,
		true,
		"el contrato de la fábrica distingue ambas fuentes",
	);
	for (const [input, label, message] of [
		[MIXED, "mezcla", "mezcla"],
		[TWO_COLORS, "dos colores", "DuoToneOutline"],
		[OPACITY, "opacidad", "opacidad"],
	] as const) {
		const result = parseIconSource(input, "Outline");
		run.check(result.kind === "error", `Outline con ${label} se rechaza`);
		if (result.kind === "error")
			run.check(
				result.problems.join(" ").includes(message),
				`se explica cómo resolver ${label}`,
			);
	}
	const moduleUrl = pathToFileURL(
		resolve("packages/icons/src/web/factory.tsx"),
	).href;
	const load: (
		url: string,
	) => Promise<{ readonly createOutlineIcon?: unknown }> = (url) => import(url);
	const factoryModule = await load(moduleUrl);
	const createOutline = factoryModule.createOutlineIcon;
	run.check(
		typeof createOutline === "function",
		"la fábrica Web se carga con import dinámico",
	);
	if (
		typeof createOutline === "function" &&
		expanded.kind === "ok" &&
		expanded.icon.variant === "Outline"
	) {
		const component: unknown = Reflect.apply(createOutline, undefined, [
			"ExpandedProbe",
			expanded.icon,
		]);
		run.check(
			typeof component === "function",
			"la fábrica crea componente para Outline expandido",
		);
	}
	const expandedMutant = await mutateIcon(
		"normalize-variant.ts",
		[
			[
				'const expandedOutline = variant === "Outline" && stroked.length === 0 && filled.length === flat.length;',
				"const expandedOutline = false;",
			],
		],
		EXPANDED,
		"Outline",
	);
	run.check(
		expandedMutant?.kind === "error",
		"muere el mutante que rechaza línea expandida",
	);
	const mutants = [
		[
			MIXED,
			[
				["if (stroked.length > 0 && filled.length > 0) {", "if (false) {"],
				[
					"else if (stroked.length !== flat.length && !expandedOutline) {",
					"else if (false) {",
				],
			],
			"mezcla",
		],
		[
			TWO_COLORS,
			[
				['if (variant === "Outline" && colors.length > 1) {', "if (false) {"],
				[
					"if (problems.length === 0 && colors.length !== (twoTone ? 2 : 1)) {",
					"if (false) {",
				],
			],
			"dos colores",
		],
		[
			OPACITY,
			[["if (!twoTone && translucent.length > 0) {", "if (false) {"]],
			"opacidad",
		],
	] as const;
	for (const [input, replacements, label] of mutants) {
		const mutant = await mutateIcon(
			"normalize-variant.ts",
			replacements,
			input,
			"Outline",
		);
		run.check(
			mutant?.kind === "ok",
			`muere el mutante que acepta Outline con ${label}`,
		);
	}
	return run.result();
}
