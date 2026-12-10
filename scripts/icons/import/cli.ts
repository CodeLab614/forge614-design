import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { normalizeRegistry } from "../register.ts";
import { applyBatch } from "./apply.ts";
import { renderContactSheet } from "./contact-sheet.ts";
import { suggestBatch, validateBatch } from "./match.ts";
import { type PreparedBrand, prepareBrand } from "./prepare.ts";
import { LOGOS_SHA, loadLogos, loadSimpleIcons } from "./sources.ts";

export interface ValidationResult {
	readonly status: number | null;
	readonly output: string;
}

function validateIcons(root: string): ValidationResult {
	const result = spawnSync("bun", ["run", "icons:validate"], {
		cwd: root,
		encoding: "utf8",
	});
	return {
		status: result.status,
		output: `${result.stdout ?? ""}${result.stderr ?? ""}`.trim(),
	};
}

export function applyAndValidate(
	brands: readonly PreparedBrand[],
	root = ".",
	validate: (root: string) => ValidationResult = validateIcons,
): ReturnType<typeof applyBatch> {
	const result = applyBatch(brands, root);
	const validation = validate(root);
	if (result.problems.length || validation.status !== 0) {
		const registered = result.registered.length
			? result.registered.join(", ")
			: "ninguna";
		const skipped = result.skipped.length
			? result.skipped.join(", ")
			: "ninguna";
		const notRegistered = brands
			.flatMap((brand) =>
				[brand.mono, brand.color].map((variant, index) => ({
					name: `${brand.name}${index === 0 ? "Mono" : "Color"}`,
					status: variant.status,
				})),
			)
			.filter(
				({ name, status }) =>
					status === "ok" &&
					!result.registered.includes(name) &&
					!result.skipped.includes(name),
			)
			.map(({ name }) => name);
		const details = [
			`Registradas: ${registered}.`,
			`Ya existentes: ${skipped}.`,
			`No registradas: ${notRegistered.length ? notRegistered.join(", ") : "ninguna"}.`,
			...result.problems,
			...(validation.status === 0
				? []
				: [
						`icons:validate falló${validation.output ? `:\n${validation.output}` : "."}`,
					]),
		];
		throw new Error(details.join("\n"));
	}
	return result;
}

function option(args: readonly string[], flag: string): string | undefined {
	const index = args.indexOf(flag);
	return index < 0 ? undefined : args[index + 1];
}

async function main(): Promise<void> {
	const args = process.argv.slice(2);
	const cacheRoot = ".cache/brand-sources";
	const [si, logos] = await Promise.all([
		loadSimpleIcons(),
		loadLogos({ sha: LOGOS_SHA, cacheDir: cacheRoot }),
	]);
	const suggestion = option(args, "--suggest");
	if (suggestion !== undefined) {
		console.log(
			JSON.stringify(
				suggestBatch(
					suggestion
						.split(",")
						.map((value) => value.trim())
						.filter(Boolean),
					si,
					logos,
				),
				null,
				2,
			),
		);
		return;
	}
	const batch = option(args, "--batch");
	if (!batch)
		throw new Error('Indica --batch <nombre> o --suggest "marca, marca".');
	const batchPath = resolve(`scripts/icons/import/batches/${batch}.json`);
	const rawEntries = JSON.parse(readFileSync(batchPath, "utf8")) as Parameters<
		typeof prepareBrand
	>[0][];
	const registry = normalizeRegistry();
	const entries = validateBatch(rawEntries, registry.icons);
	const brands: PreparedBrand[] = entries.map((entry) =>
		prepareBrand(entry, si, logos),
	);
	if (args.includes("--apply")) {
		const result = applyAndValidate(brands);
		console.log(
			`${result.registered.length} variantes registradas; ${result.skipped.length} ya existían.\nicons:validate correcto.`,
		);
		return;
	}
	const output = join(".cache/brand-import", batch);
	mkdirSync(output, { recursive: true });
	const report = brands.map((brand) => ({
		name: brand.name,
		slug: brand.slug ?? brand.name.toLowerCase(),
		...(brand.needsName ? { needsName: true } : {}),
		...(brand.reviewReason ? { reviewReason: brand.reviewReason } : {}),
		mono: describeVariant(brand.mono, "Simple Icons"),
		color: describeVariant(brand.color, "gilbarbara/logos"),
		admitted: brand.mono.status === "ok" || brand.color.status === "ok",
	}));
	writeFileSync(
		join(output, "report.json"),
		`${JSON.stringify({ batch, brands: report }, null, 2)}\n`,
	);
	writeFileSync(
		join(output, "contact-sheet.html"),
		renderContactSheet(batch, brands),
	);
	const mono = brands.filter((brand) => brand.mono.status === "ok").length;
	const color = brands.filter((brand) => brand.color.status === "ok").length;
	const both = brands.filter(
		(brand) => brand.mono.status === "ok" && brand.color.status === "ok",
	).length;
	console.log(
		`${brands.length} marcas; Mono: ${mono}; Color: ${color}; ambas: ${both}.\nInforme: ${output}/report.json\nHoja: ${output}/contact-sheet.html`,
	);
}

function describeVariant(
	variant: PreparedBrand["mono"],
	source: string,
): unknown {
	if (variant.status !== "ok")
		return {
			status: variant.status,
			reason:
				variant.status === "separated"
					? variant.reason
					: "No disponible en esta fuente",
			...(variant.status === "separated" && variant.details
				? { details: variant.details }
				: {}),
			source,
			file:
				variant.status === "separated" ? (variant.sourceFile ?? null) : null,
		};
	return {
		status: "ok",
		source,
		file: variant.sourceFile,
		license: variant.attribution.license,
		attribution: variant.attribution,
	};
}

if (import.meta.main)
	main().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
