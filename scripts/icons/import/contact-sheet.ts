import {
	type PreparedBrand,
	type PreparedVariant,
	SINGLE_COLOR_NEUTRAL_REASON,
} from "./prepare.ts";

function escapeHtml(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}

function sample(
	variant: PreparedVariant,
	label: string,
	background: string,
	color: "mono" | "color",
): string {
	const drawing =
		variant.status === "ok"
			? variant.svg
			: `<span>${variant.status === "missing" ? "No disponible" : "Separada"}</span>`;
	return `<div class="sample ${background}"><div class="drawing ${color}">${drawing}</div><span>${label}</span></div>`;
}

function attribution(variant: PreparedVariant): string {
	if (variant.status !== "ok")
		return variant.status === "missing" ? "Sin fuente" : "Separada";
	return `${variant.attribution.source} · ${variant.attribution.license}`;
}

function shortReason(reason: string): {
	readonly type: string;
	readonly text: string;
} {
	if (reason.startsWith("Licencia propia no admitida:"))
		return { type: "license", text: reason };
	if (reason.startsWith("proporción fuera de 0,5–2"))
		return { type: "ratio", text: reason };
	if (reason === SINGLE_COLOR_NEUTRAL_REASON)
		return { type: "single-color", text: reason };
	if (
		reason === "degradados o máscaras (no admitidos en Color)" ||
		reason.includes("linearGradient") ||
		reason.includes("<defs>")
	)
		return {
			type: "unsupported-svg",
			text: "SVG Color contiene recursos no admitidos, como linearGradient",
		};
	return { type: reason.split(":", 1)[0] ?? reason, text: reason };
}

export function renderContactSheet(
	batch: string,
	brands: readonly PreparedBrand[],
): string {
	const admitted = brands.filter(
		(brand) => brand.mono.status === "ok" || brand.color.status === "ok",
	).length;
	const separated = brands.length - admitted;
	const monoOk = brands.filter((brand) => brand.mono.status === "ok").length;
	const colorOk = brands.filter((brand) => brand.color.status === "ok").length;
	const monoSeparated = brands.filter(
		(brand) => brand.mono.status === "separated",
	).length;
	const colorSeparated = brands.filter(
		(brand) => brand.color.status === "separated",
	).length;
	const reasonByType = new Map<string, string>();
	for (const brand of brands)
		for (const variant of [brand.mono, brand.color])
			if (variant.status === "separated") {
				const reason = shortReason(variant.reason);
				if (!reasonByType.has(reason.type))
					reasonByType.set(reason.type, reason.text);
			}
	const reasons = [...reasonByType.values()]
		.map((reason) => `<li>${escapeHtml(reason)}</li>`)
		.join("");
	const cards = (items: readonly PreparedBrand[]): string =>
		items
			.map(
				(brand) =>
					`<article class="brand"><h2>${escapeHtml(brand.name)}</h2><p>${escapeHtml(brand.slug ?? brand.name.toLowerCase())}</p><div class="samples">${sample(brand.mono, "Mono · oscuro", "dark", "mono")}${sample(brand.mono, "Mono · claro", "light", "mono")}${sample(brand.color, "Color · oscuro", "dark", "color")}${sample(brand.color, "Color · claro", "light", "color")}</div><p>${escapeHtml(attribution(brand.mono))}</p><p>${escapeHtml(attribution(brand.color))}</p></article>`,
			)
			.join("\n");
	const accepted = brands.filter(
		(brand) => brand.mono.status === "ok" || brand.color.status === "ok",
	);
	const rejected = brands.filter(
		(brand) => brand.mono.status !== "ok" && brand.color.status !== "ok",
	);
	return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Importación ${escapeHtml(batch)}</title>
<style>
:root{color-scheme:dark;background:#111318;color:#f4f5f7;font:15px/1.5 system-ui,sans-serif}body{margin:0;padding:32px;max-width:1440px;margin-inline:auto}h1{font-size:28px}h2{font-size:18px;margin:0 0 12px}.summary{color:#b9c0cc}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:24px;margin:28px 0}.brand{background:#1b1e25;border-radius:16px;padding:20px}.samples{display:grid;grid-template-columns:1fr 1fr;gap:8px}.sample{height:112px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;border-radius:12px;color:#8b929e;font-size:12px}.drawing{width:58px;height:58px;display:grid;place-items:center}.drawing svg{width:52px;height:52px}.sample.dark{background:#252933}.sample.light{background:#f4f5f7;color:#596170}.sample.dark .drawing.mono svg{filter:invert(1)}.brand p{font-size:12px;color:#aab1bd;overflow-wrap:anywhere;margin:10px 0 0}section h2{margin-top:32px}.reasons{color:#b9c0cc}
</style></head><body><h1>Tanda ${escapeHtml(batch)}</h1><p class="summary">${brands.length} marcas · ${admitted} entran · ${separated} separadas · versiones Mono: ${monoOk} entran, ${monoSeparated} separadas · versiones Color: ${colorOk} entran, ${colorSeparated} separadas</p><section class="reasons"><h2>Motivos únicos</h2><ul>${reasons}</ul></section><div class="grid">${cards(accepted)}</div><section><h2>Marcas separadas</h2><div class="grid">${cards(rejected)}</div></section></body></html>`;
}
