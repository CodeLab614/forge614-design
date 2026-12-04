/**
 * `bun run i18n:add` — registra una traducción nueva en **todos** los idiomas.
 *
 * ## Por qué existe
 *
 * Editar `es.json` a mano funciona a la primera y falla a la segunda: alguien añade el español,
 * se le olvida el inglés, y el fallo aparece cuando otra persona cambia de idioma. Este comando
 * hace imposible ese estado — pregunta por todos los idiomas y escribe en todos o en ninguno.
 *
 * ## Flujo
 *
 * ```
 * recopilar  →  validar  →  planificar  →  previsualizar  →  aplicar  →  revalidar
 * ```
 *
 * Nada se escribe hasta el último paso, y si algo falla ahí se restaura el árbol completo. Un
 * rechazo produce **cero mutaciones**.
 *
 * ## Modos
 *
 * ```
 * bun run i18n:add                                        asistente interactivo
 * bun run i18n:add --dry-run                              calcula y enseña; no escribe nada
 * bun run i18n:add --key a.b.c --es "…" --en "…"          no interactivo, para automatizar
 * bun run i18n:add --key a.b.c --es "…" --en "…" --update actualiza una clave que ya existe
 * ```
 *
 * Los flags por idioma se derivan de `SUPPORTED_LOCALES`: al añadir un idioma aparece su flag sin
 * tocar este fichero.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import * as p from "@clack/prompts";
import { abort } from "../probes/cli-abort.ts";
import { flag } from "../probes/cli-arguments.ts";
import { readCatalog } from "./catalogs.ts";
import { KEY_CONVENTION } from "./constants.ts";
import { readLocaleContract } from "./contract.ts";
import { isValidKey } from "./keys.ts";
import {
	applyMutations,
	type CatalogMutation,
	planKeyWrite,
	validateProposedValues,
} from "./mutations.ts";
import type { CatalogFile, Problem } from "./types.ts";

const DRY_RUN = process.argv.includes("--dry-run");
const UPDATE = process.argv.includes("--update");

function abortWith(problems: readonly Problem[]): never {
	for (const problem of problems) {
		p.log.error(`${problem.scope} — ${problem.message}`);
	}
	p.outro("No se ha modificado nada.");
	process.exit(1);
}

/** Sale limpiamente si la persona canceló el asistente. */
function cancelled(value: unknown): void {
	if (p.isCancel(value)) {
		p.cancel("Operación cancelada. No se ha modificado nada.");
		process.exit(0);
	}
}

function hashOf(path: string): string {
	try {
		return createHash("sha256")
			.update(readFileSync(path))
			.digest("hex")
			.slice(0, 12);
	} catch {
		return "—";
	}
}

/**
 * El nombre legible de un idioma sale del propio catálogo (`language.names.<locale>`).
 *
 * Así el asistente no tiene una segunda lista de idiomas que mantener al día.
 */
function localeLabel(canonical: CatalogFile, locale: string): string {
	return canonical.messages.get(`language.names.${locale}`) ?? locale;
}

async function main(): Promise<void> {
	const contract = readLocaleContract();
	if (contract.kind === "error") {
		p.intro("Forge614 Translation Manager");
		abortWith(contract.problems);
	}
	const { supported, defaultLocale } = contract.contract;

	const catalogs = new Map<string, CatalogFile>();
	const readProblems: Problem[] = [];
	for (const locale of supported) {
		const catalog = readCatalog(locale);
		catalogs.set(locale, catalog);
		readProblems.push(...catalog.problems);
	}

	p.intro("Forge614 Translation Manager");

	if (readProblems.length > 0) {
		p.log.error(
			"Los catálogos actuales no son válidos: arréglalos antes de añadir nada.",
		);
		abortWith(readProblems);
	}

	const canonical = catalogs.get(defaultLocale);
	if (canonical === undefined) {
		abort(`No hay catálogo para el idioma por defecto (\`${defaultLocale}\`).`);
	}

	if (DRY_RUN) {
		p.log.info("Modo --dry-run: se calculará todo y no se escribirá nada.");
	}

	// --- 1. La clave -------------------------------------------------------------------------
	const keyFromFlag = flag("key");
	let key: string;

	if (keyFromFlag !== undefined) {
		if (!isValidKey(keyFromFlag)) {
			abort(
				`\`${keyFromFlag}\` no sigue la convención de claves.`,
				KEY_CONVENTION,
			);
		}
		key = keyFromFlag;
	} else {
		const answer = await p.text({
			message: "Clave de traducción",
			placeholder: "auth.signIn.welcomeBack",
			validate: (value) => {
				const trimmed = (value ?? "").trim();
				if (trimmed === "") {
					return "Escribe una clave.";
				}
				if (!isValidKey(trimmed)) {
					return `No sigue la convención: ${KEY_CONVENTION}`;
				}
				return undefined;
			},
		});
		cancelled(answer);
		key = String(answer).trim();
	}

	// --- 2. ¿Ya existe? ----------------------------------------------------------------------
	const existing = new Map<string, string>();
	for (const [locale, catalog] of catalogs) {
		const value = catalog.messages.get(key);
		if (value !== undefined) {
			existing.set(locale, value);
		}
	}

	if (existing.size > 0) {
		p.log.warn(`\`${key}\` ya existe.`);
		p.note(
			supported
				.map(
					(locale) =>
						`${locale.toUpperCase().padEnd(3)} ${existing.get(locale) ?? "— (falta en este idioma)"}`,
				)
				.join("\n"),
			"Valores actuales",
		);

		if (!UPDATE && keyFromFlag !== undefined) {
			abort(
				"La clave ya existe y no se ha pedido actualizarla.",
				"Una clave no se duplica ni cambia de sitio en silencio. Para cambiar sus textos, repite el comando con `--update`.",
			);
		}

		if (keyFromFlag === undefined) {
			const decision = await p.select({
				message: "¿Qué quieres hacer?",
				options: [
					{ value: "cancel", label: "Cancelar", hint: "no se modifica nada" },
					{
						value: "update",
						label: "Actualizar las traducciones",
						hint: "conserva la misma clave",
					},
				],
			});
			cancelled(decision);
			if (decision !== "update") {
				p.outro("No se ha modificado nada.");
				process.exit(0);
			}
		}
	}

	// --- 3. Los textos ------------------------------------------------------------------------
	const values = new Map<string, string>();

	for (const locale of supported) {
		const fromFlag = flag(locale);
		if (fromFlag !== undefined) {
			values.set(locale, fromFlag);
			continue;
		}
		if (keyFromFlag !== undefined) {
			abort(
				`Falta el texto para \`${locale}\`.`,
				`En modo no interactivo hay que pasar un valor por idioma: ${supported.map((entry) => `--${entry} "…"`).join(" ")}`,
			);
		}
		const answer = await p.text({
			message: localeLabel(canonical, locale),
			initialValue: existing.get(locale) ?? "",
			validate: (value) =>
				(value ?? "").trim() === "" ? "Escribe la traducción." : undefined,
		});
		cancelled(answer);
		values.set(locale, String(answer));
	}

	// --- 4. Validar antes de tocar nada -------------------------------------------------------
	const valueProblems = validateProposedValues(values);
	if (valueProblems.length > 0) {
		abortWith(valueProblems);
	}

	// --- 5. Planificar y previsualizar ---------------------------------------------------------
	const plan = planKeyWrite(key, values, catalogs);
	if (plan.kind === "error") {
		abortWith(plan.problems);
	}

	const changed = plan.mutations.filter(
		(mutation: CatalogMutation) => mutation.after !== mutation.before,
	);

	p.note(
		[
			key,
			"",
			...supported.map(
				(locale) =>
					`${locale.toUpperCase().padEnd(3)} ${values.get(locale) ?? ""}`,
			),
		].join("\n"),
		"Previsualización",
	);

	if (changed.length === 0) {
		p.log.info(
			"Los textos son idénticos a los que ya había: no hay nada que escribir.",
		);
		p.outro("Sin cambios.");
		process.exit(0);
	}

	const before = new Map(
		plan.mutations.map((mutation) => [mutation.path, hashOf(mutation.path)]),
	);

	if (DRY_RUN) {
		p.note(
			plan.mutations
				.map((mutation) => `${mutation.path}  ${before.get(mutation.path)}`)
				.join("\n"),
			"Ficheros y su hash — ninguno se ha tocado",
		);
		const unchanged = plan.mutations.every(
			(mutation) => hashOf(mutation.path) === before.get(mutation.path),
		);
		p.log[unchanged ? "success" : "error"](
			unchanged
				? "0 mutaciones, comprobado por hash."
				: "Se detectó una modificación inesperada.",
		);
		p.outro("Simulación terminada.");
		process.exit(unchanged ? 0 : 1);
	}

	// --- 6. Confirmar y aplicar -----------------------------------------------------------------
	if (keyFromFlag === undefined) {
		const confirmed = await p.confirm({ message: "¿Aplicar?" });
		cancelled(confirmed);
		if (confirmed !== true) {
			p.outro("No se ha modificado nada.");
			process.exit(0);
		}
	}

	const applied = applyMutations(plan.mutations, supported, defaultLocale);
	if (applied.kind === "error") {
		for (const problem of applied.problems) {
			p.log.error(`${problem.scope} — ${problem.message}`);
		}
		p.log[applied.restored ? "warn" : "error"](
			applied.restored
				? "Se ha restaurado el estado anterior byte a byte: no queda ningún cambio a medias."
				: "No se pudo restaurar algún fichero. Revisa `git diff` antes de continuar.",
		);
		p.outro("No se ha modificado nada.");
		process.exit(1);
	}

	p.log.success(
		`\`${key}\` registrada en ${supported.length} idioma(s): ${supported.join(", ")}.`,
	);
	p.outro("Ejecuta `bun run i18n:validate` para comprobar el conjunto.");
}

main();
