import svgpath from "svgpath";
import type { IconAttribution } from "../attribution.ts";
import { parseCssColor } from "../colors.ts";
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

const OBJECT_BOUNDING_BOX_TRANSFORM_REASON =
	"degradado relativo a la forma con giro o inclinación: no se puede aplanar con exactitud";

function transformedPoint(
	transforms: readonly string[],
	x: number,
	y: number,
): [number, number] {
	const path = svgpath(`M${x} ${y}`);
	for (const transform of [...transforms].reverse()) path.transform(transform);
	const match = /^M\s*(-?[\d.eE+]+)[,\s]+(-?[\d.eE+]+)/.exec(
		path.round(12).toString(),
	);
	if (!match)
		throw new Error("no se pudo calcular la matriz de transformaciones");
	return [Number(match[1]), Number(match[2])];
}

function hasRotationOrSkew(transforms: readonly string[]): boolean {
	if (transforms.length === 0) return false;
	const [originX, originY] = transformedPoint(transforms, 0, 0);
	const [, xY] = transformedPoint(transforms, 1, 0);
	const [yX] = transformedPoint(transforms, 0, 1);
	return Math.abs(xY - originY) > 1e-10 || Math.abs(yX - originX) > 1e-10;
}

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
	const gradients = new Map<string, XmlElement>();
	const collectGradients = (element: XmlElement): void => {
		if (
			element.name === "linearGradient" ||
			element.name === "radialGradient"
		) {
			const id = element.attributes.find(
				(attribute) => attribute.name === "id",
			)?.value;
			if (id) gradients.set(id, element);
		}
		for (const child of element.children) collectGradients(child);
	};
	collectGradients(parsed.root);
	const ids = new Set(gradients.keys());
	const resolvedGradients = new Map<string, XmlElement>();
	const resolveGradient = (
		id: string,
		seen = new Set<string>(),
	): XmlElement | undefined => {
		const cached = resolvedGradients.get(id);
		if (cached) return cached;
		const source = gradients.get(id);
		if (!source || seen.has(id)) return undefined;
		seen.add(id);
		const href = source.attributes.find(
			(attribute) =>
				attribute.name === "href" || attribute.name === "xlink:href",
		)?.value;
		const parentId = href?.match(/^#([A-Za-z_][\w.-]*)$/)?.[1];
		const parent = parentId ? resolveGradient(parentId, seen) : undefined;
		const inherited = new Map(
			parent?.attributes.map(({ name, value }) => [name, value]),
		);
		for (const { name, value } of source.attributes)
			if (name !== "href" && name !== "xlink:href") inherited.set(name, value);
		const stops =
			source.children.length > 0 ? source.children : (parent?.children ?? []);
		const result: XmlElement = {
			...source,
			attributes: [...inherited].map(([name, value]) => ({ name, value })),
			children: stops,
		};
		resolvedGradients.set(id, result);
		return result;
	};
	const gradientCopies: XmlElement[] = [];
	const copies = new Map<string, string>();
	const transformMatrix = (transforms: readonly string[]): string => {
		const [x0, y0] = transformedPoint(transforms, 0, 0);
		const [x1, y1] = transformedPoint(transforms, 1, 0);
		const [x2, y2] = transformedPoint(transforms, 0, 1);
		const values = [x1 - x0, y1 - y0, x2 - x0, y2 - y0, x0, y0].map((value) => {
			const rounded = Number(value.toFixed(6));
			return Object.is(rounded, -0) ? 0 : rounded;
		});
		return `matrix(${values.join(",")})`;
	};
	const assignGradientCopies = (
		element: XmlElement,
		ancestors: readonly string[] = [],
		inheritedFill?: string,
	): XmlElement => {
		const ownTransform = element.attributes.find(
			(attribute) => attribute.name === "transform",
		)?.value;
		const transforms =
			ownTransform === undefined ? ancestors : [...ancestors, ownTransform];
		const ownFill = element.attributes.find(
			(attribute) => attribute.name === "fill",
		)?.value;
		const fill = ownFill ?? inheritedFill;
		const gradientId = fill?.match(/^url\(#([^)]*)\)$/)?.[1];
		let rewrittenFill = ownFill;
		if (
			gradientId &&
			transforms.length > 0 &&
			element.name !== "svg" &&
			element.name !== "g" &&
			element.name !== "defs"
		) {
			const gradient = resolveGradient(gradientId);
			const units = gradient?.attributes.find(
				(attribute) => attribute.name === "gradientUnits",
			)?.value;
			if (gradient && units === "userSpaceOnUse") {
				const shapeMatrix = transformMatrix(transforms);
				if (shapeMatrix !== "matrix(1,0,0,1,0,0)") {
					const ownGradientTransform = gradient.attributes.find(
						(attribute) => attribute.name === "gradientTransform",
					)?.value;
					const composed = [
						...transforms,
						...(ownGradientTransform ? [ownGradientTransform] : []),
					];
					const matrix = transformMatrix(composed);
					const key = `${gradientId}:${matrix}`;
					let copyId = copies.get(key);
					if (!copyId) {
						let suffix = 1;
						do copyId = `${gradientId}-transform-${suffix++}`;
						while (ids.has(copyId));
						ids.add(copyId);
						copies.set(key, copyId);
						gradientCopies.push({
							...gradient,
							attributes: [
								...gradient.attributes.filter(
									({ name }) =>
										name !== "href" &&
										name !== "xlink:href" &&
										name !== "id" &&
										name !== "gradientUnits" &&
										name !== "gradientTransform",
								),
								{ name: "id", value: copyId },
								{ name: "gradientUnits", value: "userSpaceOnUse" },
								{ name: "gradientTransform", value: matrix },
							],
						});
					}
					rewrittenFill = `url(#${copyId})`;
				}
			}
		}
		const attributes = element.attributes.map((attribute) =>
			attribute.name === "fill" && rewrittenFill !== undefined
				? { ...attribute, value: rewrittenFill }
				: attribute,
		);
		if (ownFill === undefined && rewrittenFill !== undefined)
			attributes.push({ name: "fill", value: rewrittenFill });
		return {
			...element,
			attributes,
			children: element.children.map((child) =>
				assignGradientCopies(child, transforms, fill),
			),
		};
	};
	let root = assignGradientCopies(parsed.root);
	if (gradientCopies.length > 0) {
		const addCopies = (element: XmlElement): XmlElement => {
			if (element.name === "defs")
				return {
					...element,
					children: [...element.children, ...gradientCopies],
				};
			return { ...element, children: element.children.map(addCopies) };
		};
		if (root.children.some((child) => child.name === "defs"))
			root = addCopies(root);
		else
			root = {
				...root,
				children: [
					{ name: "defs", attributes: [], children: gradientCopies, text: "" },
					...root.children,
				],
			};
	}
	const usesObjectBoundingBox = (
		fill: string | undefined,
		seen = new Set<string>(),
	): boolean => {
		const id = fill?.match(/^url\(#([^)]*)\)$/)?.[1];
		if (!id || seen.has(id)) return false;
		seen.add(id);
		const gradient = gradients.get(id);
		if (!gradient) return false;
		const units = gradient.attributes.find(
			(attribute) => attribute.name === "gradientUnits",
		)?.value;
		if (units) return units === "objectBoundingBox";
		const href = gradient.attributes.find(
			(attribute) =>
				attribute.name === "href" || attribute.name === "xlink:href",
		)?.value;
		return href ? usesObjectBoundingBox(`url(${href})`, seen) : true;
	};
	const hasTransform = (element: XmlElement): boolean =>
		element.attributes.some((attribute) => attribute.name === "transform") ||
		element.children.some(hasTransform);
	if (!hasTransform(parsed.root)) return svg;
	const serialize = (
		element: XmlElement,
		ancestors: readonly string[] = [],
		inheritedFill?: string,
	): string => {
		const ownTransform = element.attributes.find(
			(attribute) => attribute.name === "transform",
		)?.value;
		const transforms =
			ownTransform === undefined ? ancestors : [...ancestors, ownTransform];
		const gradient =
			element.name === "linearGradient" || element.name === "radialGradient";
		const transformed =
			transforms.length > 0 &&
			element.name !== "svg" &&
			element.name !== "g" &&
			element.name !== "defs" &&
			element.name !== "stop" &&
			!gradient;
		const fill =
			element.attributes.find((attribute) => attribute.name === "fill")
				?.value ?? inheritedFill;
		if (
			transformed &&
			usesObjectBoundingBox(fill) &&
			hasRotationOrSkew(transforms)
		)
			throw new Error(OBJECT_BOUNDING_BOX_TRANSFORM_REASON);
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
			: `<${name}${attrs}>${element.children.map((child) => serialize(child, transforms, fill)).join("")}</${name}>`;
	};
	return serialize(root);
}

function normalizeImportedColors(svg: string): string {
	const parsed = parseXml(svg);
	if (parsed.kind === "error") return svg;
	const serialize = (element: XmlElement): string => {
		const attributes = element.attributes.map(({ name, value }) => {
			if (name !== "fill" && name !== "stop-color") return { name, value };
			const color = parseCssColor(value);
			return {
				name,
				value:
					color && color.hex !== "none" && color.hex !== "currentColor"
						? color.hex
						: value,
			};
		});
		if (element.name === "stop") {
			const raw = element.attributes.find(
				(attribute) => attribute.name === "stop-color",
			)?.value;
			const color = raw === undefined ? undefined : parseCssColor(raw);
			if (color && color.alpha < 1) {
				const current = element.attributes.find(
					(attribute) => attribute.name === "stop-opacity",
				)?.value;
				const opacity =
					(current === undefined ? 1 : Number(current)) * color.alpha;
				const existing = attributes.find(
					(attribute) => attribute.name === "stop-opacity",
				);
				if (existing) existing.value = String(opacity);
				else attributes.push({ name: "stop-opacity", value: String(opacity) });
			}
		}
		const attrs = attributes
			.map(({ name, value }) => ` ${name}="${escapeXml(value)}"`)
			.join("");
		return element.children.length === 0
			? `<${element.name}${attrs}/>`
			: `<${element.name}${attrs}>${element.children.map(serialize).join("")}</${element.name}>`;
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
		if (/spreadMethod/.test(problem))
			summaries.add("spreadMethod distinto de pad (no admitido en Color)");
		else if (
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
		normalizeImportedColors(cleanSourceSvg(flattenTransforms(svg))),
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
						normalizeImportedColors(cleanSourceSvg(flattenTransforms(svg))),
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
					if (
						fills.size === 1 &&
						typeof onlyFill === "string" &&
						isNeutralColor(onlyFill)
					)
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
	if (entry.reviewReason) {
		mono = { status: "separated", reason: entry.reviewReason };
		color = { status: "separated", reason: entry.reviewReason };
	}
	return { ...entry, mono, color };
}
