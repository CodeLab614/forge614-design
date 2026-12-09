import svgpath from "svgpath";
import type { IconAttribution } from "../attribution.ts";
import { ICON_LICENSES } from "../foundation.ts";
import { parseIconSource } from "../normalize.ts";
import { serializeSvg } from "../register.ts";
import { parseXml, type XmlElement } from "../xml.ts";
import type { BatchEntry } from "./match.ts";
import {
	type LogosIndex,
	type SimpleIconsIndex,
	sourceAttribution,
} from "./sources.ts";

export type PreparedVariant =
	| {
			readonly status: "ok";
			readonly svg: string;
			readonly attribution: IconAttribution;
			readonly sourceFile: string;
	  }
	| {
			readonly status: "separated";
			readonly reason: string;
			readonly details?: string;
			readonly sourceFile?: string;
	  }
	| { readonly status: "missing" };
export interface PreparedBrand extends BatchEntry {
	readonly mono: PreparedVariant;
	readonly color: PreparedVariant;
}

function cleanSourceSvg(svg: string): string {
	return svg
		.replace(/<title\b[^>]*>[\s\S]*?<\/title\s*>/gi, "")
		.replace(
			/<svg\b([^>]*)>/i,
			(_tag, attributes: string) =>
				`<svg${attributes.replace(/\s+(?:role|preserveAspectRatio)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")}>`,
		);
}

const GEOMETRY_ATTRIBUTES = new Set([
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
]);

function numberAttribute(
	element: XmlElement,
	name: string,
	fallback = 0,
): number {
	const raw = element.attributes.find(
		(attribute) => attribute.name === name,
	)?.value;
	const value = raw === undefined ? fallback : Number(raw);
	if (!Number.isFinite(value))
		throw new Error(`<${element.name} ${name}> no es numérico`);
	return value;
}

function basicShapePath(element: XmlElement): string {
	const n = (name: string, fallback = 0) =>
		numberAttribute(element, name, fallback);
	switch (element.name) {
		case "rect": {
			const x = n("x");
			const y = n("y");
			const width = n("width");
			const height = n("height");
			if (width < 0 || height < 0)
				throw new Error("rect con medidas negativas");
			const rx = Math.min(n("rx", n("ry")), width / 2);
			const ry = Math.min(n("ry", n("rx")), height / 2);
			if (!rx || !ry) return `M${x} ${y}h${width}v${height}h-${width}z`;
			return `M${x + rx} ${y}h${width - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${height - 2 * ry}a${rx} ${ry} 0 0 1 -${rx} ${ry}h-${width - 2 * rx}a${rx} ${ry} 0 0 1 -${rx} -${ry}v-${height - 2 * ry}a${rx} ${ry} 0 0 1 ${rx} -${ry}z`;
		}
		case "circle": {
			const cx = n("cx");
			const cy = n("cy");
			const r = n("r");
			return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 -${2 * r} 0z`;
		}
		case "ellipse": {
			const cx = n("cx");
			const cy = n("cy");
			const rx = n("rx");
			const ry = n("ry");
			return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 -${2 * rx} 0z`;
		}
		case "line":
			return `M${n("x1")} ${n("y1")}L${n("x2")} ${n("y2")}`;
		case "polygon":
		case "polyline": {
			const points =
				element.attributes.find((attribute) => attribute.name === "points")
					?.value ?? "";
			const values = points
				.trim()
				.split(/[\s,]+/)
				.map(Number);
			if (
				values.length < 2 ||
				values.length % 2 ||
				values.some((value) => !Number.isFinite(value))
			)
				throw new Error(`<${element.name}> points inválidos`);
			return `M${values[0]} ${values[1]}${values.slice(2).reduce((path, value, index) => (index % 2 ? `${path}${value} ` : `${path}L${value} `), "")}${element.name === "polygon" ? "Z" : ""}`;
		}
		default:
			return "";
	}
}

function escapeXml(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll('"', "&quot;")
		.replaceAll("<", "&lt;");
}

/** Aplana la lista de transformaciones SVG antes de entregarla al validador estricto. */
function flattenTransforms(svg: string): string {
	const parsed = parseXml(svg);
	if (parsed.kind === "error") return svg;
	const hasTransform = (element: XmlElement): boolean =>
		element.attributes.some((attribute) => attribute.name === "transform") ||
		element.children.some(hasTransform);
	if (!hasTransform(parsed.root)) return svg;
	const serialize = (
		element: XmlElement,
		ancestors: readonly string[] = [],
	): string => {
		const ownTransform = element.attributes.find(
			(attribute) => attribute.name === "transform",
		)?.value;
		const transforms =
			ownTransform === undefined ? ancestors : [...ancestors, ownTransform];
		const transformed =
			transforms.length > 0 && element.name !== "svg" && element.name !== "g";
		let name = element.name;
		const attributes = element.attributes
			.filter(
				(attribute) =>
					attribute.name !== "transform" &&
					(!transformed || !GEOMETRY_ATTRIBUTES.has(attribute.name)),
			)
			.map((attribute) => [attribute.name, attribute.value] as const);
		if (transformed) {
			const d =
				element.name === "path"
					? (element.attributes.find((attribute) => attribute.name === "d")
							?.value ?? "")
					: basicShapePath(element);
			const path = svgpath(d);
			for (const transform of [...transforms].reverse())
				path.transform(transform);
			name = "path";
			attributes.push(["d", path.round(6).toString()]);
		}
		const attrs = attributes
			.map(([key, value]) => ` ${key}="${escapeXml(value)}"`)
			.join("");
		return element.children.length === 0
			? `<${name}${attrs}/>`
			: `<${name}${attrs}>${element.children.map((child) => serialize(child, transforms)).join("")}</${name}>`;
	};
	return serialize(parsed.root);
}

export function squareViewBox(viewBox: string): string {
	const values = viewBox
		.trim()
		.split(/[\s,]+/)
		.map(Number);
	if (values.length !== 4 || values.some((value) => !Number.isFinite(value)))
		throw new Error(`viewBox inválido: ${viewBox}`);
	const [x = 0, y = 0, width = 0, height = 0] = values;
	if (width <= 0 || height <= 0)
		throw new Error(`viewBox inválido: ${viewBox}`);
	const side = Math.max(width, height);
	return `${x - (side - width) / 2} ${y - (side - height) / 2} ${side} ${side}`;
}

export const SINGLE_COLOR_NEUTRAL_REASON =
	"un solo color neutro: ya lo cubre Mono";

const SHAPES_NOTICE =
	"Los iconos solo llevan formas: svg, g, path, circle, ellipse, rect, line, polyline, polygon";

function problemDetails(problems: readonly string[]): string {
	const shapesNotice = SHAPES_NOTICE;
	const hasShapesNotice = problems.some((problem) =>
		problem.includes(shapesNotice),
	);
	const unique = new Set(
		problems.map((problem) =>
			problem
				.replace(/<\w+ (fill|stroke)="url\([^)]*\)">/g, '<forma $1="url(…)">')
				.replace(`. ${shapesNotice}`, ""),
		),
	);
	if (hasShapesNotice) unique.add(shapesNotice);
	return [...unique].join("; ");
}

function problemSummary(problems: readonly string[]): {
	readonly reason: string;
	readonly details: string;
} {
	const summaries = new Set<string>();
	for (const problem of problems) {
		if (
			/<defs>|<mask>|linearGradient|radialGradient|\bmask\b|url\(/i.test(
				problem,
			)
		)
			summaries.add("degradados o máscaras (no admitidos en Color)");
		else if (/<g transform>/i.test(problem))
			summaries.add("<g transform> no admitido");
		else summaries.add(problem.replace(`. ${SHAPES_NOTICE}`, ""));
	}
	return {
		reason: [...summaries].join("; "),
		details: problemDetails(problems),
	};
}

class SvgProblemsError extends Error {
	readonly details: string;

	constructor(problems: readonly string[]) {
		const summary = problemSummary(problems);
		super(summary.reason);
		this.details = summary.details;
	}
}

function isNeutralColor(color: string): boolean {
	const hex = color.slice(1);
	const channels = [0, 2, 4].map((offset) =>
		Number.parseInt(hex.slice(offset, offset + 2), 16),
	);
	return Math.max(...channels) - Math.min(...channels) <= 16;
}

function serialize(
	svg: string,
	variant: "Mono" | "Color",
	square = false,
): string {
	const parsed = parseIconSource(
		cleanSourceSvg(flattenTransforms(svg)),
		variant,
	);
	if (parsed.kind === "error") throw new SvgProblemsError(parsed.problems);
	let result = serializeSvg(parsed.icon);
	if (variant === "Color" && square) {
		const viewBox = parsed.icon.geometry.viewBox;
		result = result.replace(
			`viewBox="${viewBox}"`,
			`viewBox="${squareViewBox(viewBox)}"`,
		);
	}
	const output = parseXml(result);
	if (output.kind === "error")
		throw new Error(`el SVG generado no es XML válido: ${output.message}`);
	return result;
}

function dimensions(svg: string): [number, number] | undefined {
	const viewBox = svg.match(/\bviewBox\s*=\s*["']([^"']+)["']/i)?.[1];
	if (viewBox) {
		const values = viewBox
			.trim()
			.split(/[\s,]+/)
			.map(Number);
		const width = values[2];
		const height = values[3];
		if (
			values.length === 4 &&
			values.every(Number.isFinite) &&
			width !== undefined &&
			height !== undefined
		)
			return [width, height];
	}
	const root = svg.match(/<svg\b([^>]*)>/i)?.[1] ?? "";
	const width = root.match(/\bwidth\s*=\s*["']([\d.]+)(?:px)?["']/i)?.[1];
	const height = root.match(/\bheight\s*=\s*["']([\d.]+)(?:px)?["']/i)?.[1];
	if (width === undefined || height === undefined) return undefined;
	const size: [number, number] = [Number(width), Number(height)];
	return size.every((value) => Number.isFinite(value) && value > 0)
		? size
		: undefined;
}

export function prepareBrand(
	entry: BatchEntry,
	si: SimpleIconsIndex,
	logos: LogosIndex,
): PreparedBrand {
	let mono: PreparedVariant = { status: "missing" };
	if (entry.simpleIcons) {
		const sourceFile = `icons/${entry.simpleIcons}.svg`;
		const item = si.find((record) => record.slug === entry.simpleIcons);
		if (!item)
			mono = {
				status: "separated",
				reason: `No se encontró el slug ${entry.simpleIcons} en Simple Icons`,
				sourceFile,
			};
		else {
			const license = item.license?.type ?? "CC0-1.0";
			if (!(ICON_LICENSES as readonly string[]).includes(license))
				mono = {
					status: "separated",
					reason: `Licencia propia no admitida: ${license}`,
					sourceFile,
				};
			else
				try {
					mono = {
						status: "ok",
						svg: serialize(item.svg, "Mono"),
						attribution: sourceAttribution(
							"simple-icons",
							item.title,
							license as IconAttribution["license"],
						),
						sourceFile,
					};
				} catch (error) {
					mono = {
						status: "separated",
						reason: error instanceof Error ? error.message : String(error),
						...(error instanceof SvgProblemsError
							? { details: error.details }
							: {}),
						sourceFile,
					};
				}
		}
	}
	let color: PreparedVariant = { status: "missing" };
	if (entry.logos) {
		const item = logos.find((record) => record.shortname === entry.logos);
		if (!item)
			color = {
				status: "separated",
				reason: `No se encontró el shortname ${entry.logos} en gilbarbara/logos`,
			};
		else {
			const iconFile = `${item.shortname}-icon.svg`;
			let file =
				item.files.includes(iconFile) && item.svgs[iconFile]
					? iconFile
					: undefined;
			if (!file) {
				const mainFile = `${item.shortname}.svg`;
				const mainSvg = item.svgs[mainFile];
				const size = mainSvg ? dimensions(mainSvg) : undefined;
				if (
					mainSvg &&
					size &&
					size[1] !== 0 &&
					size[0] / size[1] >= 0.5 &&
					size[0] / size[1] <= 2
				)
					file = mainFile;
				else if (mainSvg && size)
					color = {
						status: "separated",
						reason:
							"proporción fuera de 0,5–2: probablemente un logotipo con nombre",
						sourceFile: `logos/${mainFile}`,
					};
				else if (mainSvg)
					color = {
						status: "separated",
						reason:
							"no tiene viewBox ni medidas; no se puede calcular la proporción",
						sourceFile: `logos/${mainFile}`,
					};
				else
					color = {
						status: "separated",
						reason: `No se encontró ${iconFile} ni ${mainFile}`,
					};
			}
			if (file) {
				try {
					const svg = item.svgs[file];
					if (!svg) throw new Error(`No se encontró ${file}`);
					const parsed = parseIconSource(
						cleanSourceSvg(flattenTransforms(svg)),
						"Color",
					);
					if (parsed.kind === "error")
						throw new SvgProblemsError(parsed.problems);
					if (parsed.icon.variant !== "Color")
						throw new Error("no se pudo normalizar Color");
					const fills = new Set(
						parsed.icon.geometry.shapes.map((shape) => shape.fill),
					);
					const [onlyFill] = fills;
					if (fills.size === 1 && onlyFill && isNeutralColor(onlyFill))
						throw new Error(SINGLE_COLOR_NEUTRAL_REASON);
					color = {
						status: "ok",
						svg: serialize(svg, "Color", true),
						attribution: sourceAttribution(
							"logos",
							file.replace(/\.svg$/i, ""),
						),
						sourceFile: `logos/${file}`,
					};
				} catch (error) {
					color = {
						status: "separated",
						reason: error instanceof Error ? error.message : String(error),
						...(error instanceof SvgProblemsError
							? { details: error.details }
							: {}),
						sourceFile: `logos/${file}`,
					};
				}
			}
		}
	}
	return { ...entry, mono, color };
}
