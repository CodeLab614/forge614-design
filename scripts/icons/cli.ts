import * as p from "@clack/prompts";
import { strictFlag } from "../probes/cli-arguments.ts";
import {
	ICON_LICENSES,
	type IconAttribution,
	parseAttribution,
} from "./attribution.ts";
import { ICON_CATEGORIES } from "./category.ts";
import {
	BRAND_VARIANTS,
	ICON_VARIANTS,
	VARIANT_BY_SLUG,
	VARIANT_SLUGS,
	type Variant,
} from "./contract.ts";
import { normalizeIconName } from "./naming.ts";
import { applyRegistration, planRegistration } from "./register.ts";
import { discoverIcons, type RegistryProblem } from "./registry.ts";
import { MAX_SVG_LENGTH, parseXml } from "./xml.ts";

class ReportedError extends Error {}

function report(problems: readonly RegistryProblem[]): never {
	for (const problem of problems)
		console.error(`${problem.scope} — ${problem.message}`);
	process.exitCode = 1;
	throw new ReportedError("No se ha modificado nada.");
}
function response<T>(value: T | symbol): T {
	if (p.isCancel(value))
		throw new Error("Operación cancelada. No se ha modificado nada.");
	return value;
}
async function askText(
	message: string,
	initialValue?: string,
): Promise<string> {
	return response(
		await p.text({
			message,
			...(initialValue === undefined ? {} : { initialValue }),
			validate: (value) =>
				value?.trim() ? undefined : "Este campo es obligatorio.",
		}),
	);
}
function requireFlags(flags: readonly string[]): void {
	if (process.stdin.isTTY === true || flags.length === 0) return;
	const missing = flags.map((flag) => `--${flag}`).join(", ");
	const verb = flags.length === 1 ? "Falta" : "Faltan";
	throw new Error(
		`${verb} ${missing}: con el SVG por tubería hay que pasar todas las flags.`,
	);
}
export async function collectSvgChunks(
	chunks: AsyncIterable<string>,
	max: number,
): Promise<string> {
	const collected: string[] = [];
	let length = 0;
	for await (const chunk of chunks) {
		length += chunk.length;
		if (length > max)
			throw new Error(`El SVG supera el límite de ${max} caracteres.`);
		collected.push(chunk);
	}
	return collected.join("");
}

async function readSvg(): Promise<string> {
	if (process.stdin.isTTY !== true) {
		process.stdin.setEncoding("utf8");
		return collectSvgChunks(process.stdin, MAX_SVG_LENGTH);
	}
	console.log("Pega el SVG; el registro continuará al completar el documento:");
	const input = process.stdin;
	const escapeCharacter = String.fromCharCode(27);
	const pasteMarkers = [`${escapeCharacter}[200~`, `${escapeCharacter}[201~`];
	const interrupt = String.fromCharCode(3);
	return new Promise((resolve) => {
		let buffer = "";
		let stopped = false;
		const stop = (): void => {
			if (stopped) return;
			stopped = true;
			input.off("data", onData);
			input.setRawMode(false);
			input.pause();
			process.stdout.write("\n");
		};
		const onData = (chunk: string): void => {
			if (chunk.includes(interrupt)) {
				stop();
				p.cancel("Registro cancelado.");
				process.exitCode = 130;
				resolve("");
				return;
			}
			let text = chunk;
			for (const marker of pasteMarkers) text = text.replaceAll(marker, "");
			text = text.replaceAll("\r", "\n");
			buffer += text;
			process.stdout.write(text);
			if (
				buffer.length > MAX_SVG_LENGTH ||
				parseXml(buffer).kind === "ok" ||
				buffer.includes("</svg>") ||
				/\n[ \t]*\n$/.test(buffer)
			) {
				stop();
				resolve(buffer);
			}
		};
		input.setEncoding("utf8");
		input.setRawMode(true);
		input.resume();
		input.on("data", onData);
		input.on("error", (error: Error) => {
			stop();
			console.error(error.message);
			process.exitCode = 1;
			resolve("");
		});
	});
}
async function attributionFromFlagsOrPrompt(
	existing: IconAttribution | undefined,
): Promise<IconAttribution | undefined> {
	const source = strictFlag("source");
	const author = strictFlag("author");
	const license = strictFlag("license");
	const url = strictFlag("url");
	const original = strictFlag("original");
	const missing: string[] = [];
	if (source === undefined && existing?.source === undefined)
		missing.push("source");
	if (author === undefined && existing?.author === undefined)
		missing.push("author");
	if (license === undefined && existing?.license === undefined)
		missing.push("license");
	if (url === undefined && existing?.url === undefined) missing.push("url");
	requireFlags(missing);
	if (
		existing !== undefined &&
		[source, author, license, url, original].every(
			(field) => field === undefined,
		)
	)
		return undefined;
	const values = {
		source:
			source ?? existing?.source ?? (await askText("Fuente de los iconos")),
		author: author ?? existing?.author ?? (await askText("Autoría")),
		license:
			license ??
			existing?.license ??
			response(
				await p.select({
					message: "Licencia",
					options: ICON_LICENSES.map((value) => ({ value, label: value })),
				}),
			),
		url: url ?? existing?.url ?? (await askText("URL de la fuente")),
		...(original === undefined && existing?.original === undefined
			? {}
			: { original: original ?? existing?.original }),
	};
	const parsed = parseAttribution(JSON.stringify(values));
	if ("problem" in parsed)
		throw new Error(`Atribución inválida: ${parsed.problem}`);
	return parsed.attribution;
}

async function main(): Promise<void> {
	for (const arg of process.argv.slice(2)) {
		if (
			arg.startsWith("--") &&
			![
				"--name",
				"--slug",
				"--variant",
				"--category",
				"--source",
				"--author",
				"--license",
				"--url",
				"--original",
				"--dry-run",
			].includes(arg)
		)
			throw new Error(`Flag no reconocido: ${arg}`);
	}
	const nameFlag = strictFlag("name");
	requireFlags(nameFlag === undefined ? ["name"] : []);
	const rawName = nameFlag ?? (await askText("Nombre del icono"));
	const normalized = normalizeIconName(rawName);
	if (normalized.kind === "error")
		report([{ scope: "nombre", message: normalized.problem }]);
	const slug = strictFlag("slug") ?? normalized.slug;
	if (slug === undefined)
		report([
			{
				scope: "slug",
				message: `"${normalized.name}" lleva mayúsculas seguidas; indica --slug explícitamente`,
			},
		]);
	if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
		report([
			{
				scope: "slug",
				message: `"${slug}" no es válido: se espera kebab-case en minúsculas`,
			},
		]);
	const variantFlag = strictFlag("variant");
	requireFlags(variantFlag === undefined ? ["variant"] : []);
	const rawVariant =
		variantFlag ??
		response(
			await p.select({
				message: "Variante",
				options: [...ICON_VARIANTS, ...BRAND_VARIANTS].map((value) => ({
					value: VARIANT_SLUGS[value],
					label: VARIANT_SLUGS[value],
				})),
			}),
		);
	const variant = VARIANT_BY_SLUG.get(rawVariant);
	if (variant === undefined)
		report([
			{ scope: "variante", message: `Variante inválida: ${rawVariant}` },
		]);
	const current = discoverIcons();
	if (current.problems.length) report(current.problems);
	const attributionRecord = current.attributions.find(
		(icon) => icon.slug === slug,
	);
	const existing =
		attributionRecord?.variants?.[variant] ?? attributionRecord?.attribution;
	const existingCategory = current.attributions.find(
		(icon) => icon.slug === slug,
	)?.category;
	const categoryFlag = strictFlag("category");
	let category = categoryFlag ?? existingCategory;
	if (
		categoryFlag !== undefined &&
		!(ICON_CATEGORIES as readonly string[]).includes(categoryFlag)
	)
		throw new Error(
			`Categoría inválida: ${categoryFlag}. Categorías válidas: ${ICON_CATEGORIES.join(", ")}`,
		);
	if (category === undefined) {
		requireFlags(["category"]);
		category = response(
			await p.select({
				message: "Categoría",
				options: ICON_CATEGORIES.map((value) => ({ value, label: value })),
			}),
		);
	}
	const attribution = await attributionFromFlagsOrPrompt(existing);
	const svg = await readSvg();
	if (process.exitCode === 130) return;
	const result = planRegistration({
		name: rawName,
		slug,
		variant: variant as Variant,
		svg,
		category,
		...(attribution === undefined ? {} : { attribution }),
	});
	if (result.kind === "error") report(result.problems);
	if (process.argv.includes("--dry-run")) {
		console.log("Plan de registro (simulación; no se escribió nada):");
		for (const write of result.plan.writes)
			console.log(`\n--- ${write.path} ---\n${write.content}`);
		return;
	}
	const applied = applyRegistration(result.plan);
	if (applied.kind === "error") report(applied.problems);
	console.log(
		`${normalized.name}${variant} registrado correctamente. El icono saldrá en la próxima \`bun run registry:release --version <X.Y.Z>\`.`,
	);
}

if (import.meta.main)
	main().catch((error: unknown) => {
		if (!(error instanceof ReportedError))
			console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
