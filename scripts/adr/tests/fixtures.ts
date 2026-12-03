import type { Language } from "../contract.ts";

/** Un ADR válido en el idioma pedido, con los valores que cambie cada prueba. */
export function adrText(
	language: Language,
	overrides: Partial<{
		number: string;
		title: string;
		date: string;
		status: string;
		issue: string;
	}> = {},
): string {
	const value = {
		number: "0001",
		title: language === "es" ? "Una decisión" : "A decision",
		date: "2026-12-02",
		status: language === "es" ? "propuesta" : "proposed",
		issue: "#2",
		...overrides,
	};
	if (language === "es") {
		return [
			`# ${value.number} — ${value.title}`,
			"",
			`**Fecha:** ${value.date}`,
			`**Estado:** ${value.status}`,
			`**Issue:** ${value.issue}`,
			"**Reemplaza a:** —",
			"**Reemplazada por:** —",
			"",
			"## Contexto",
			"",
			"## Decisión",
			"",
			"## Alternativas descartadas",
			"",
			"## Consecuencias",
			"",
		].join("\n");
	}
	return [
		`# ${value.number} — ${value.title}`,
		"",
		`**Date:** ${value.date}`,
		`**Status:** ${value.status}`,
		`**Issue:** ${value.issue}`,
		"**Supersedes:** —",
		"**Superseded by:** —",
		"",
		"## Context",
		"",
		"## Decision",
		"",
		"## Alternatives considered",
		"",
		"## Consequences",
		"",
	].join("\n");
}
