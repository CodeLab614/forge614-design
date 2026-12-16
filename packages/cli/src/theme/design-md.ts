import type { ThemeManifest } from "./manifest";

export function renderDesignMd(manifest: ThemeManifest): string {
	const lines = [
		"---",
		`${yamlKey("name")}: ${yamlString(manifest.name)}`,
		`${yamlKey("title")}: ${yamlString(manifest.title)}`,
		`${yamlKey("version")}: ${yamlString(manifest.version)}`,
		`${yamlKey("tokens")}:`,
	];
	for (const namespace of Object.keys(manifest.tokens).sort()) {
		lines.push(`  ${yamlKey(namespace)}:`);
		const entries = manifest.tokens[namespace as keyof ThemeManifest["tokens"]];
		for (const token of Object.keys(entries).sort()) {
			const value = entries[token as keyof typeof entries];
			if (
				typeof value === "object" &&
				value !== null &&
				"light" in value &&
				"dark" in value
			) {
				lines.push(
					`    ${yamlKey(token)}:`,
					`      ${yamlKey("light")}: ${yamlString(value.light)}`,
					`      ${yamlKey("dark")}: ${yamlString(value.dark)}`,
				);
			} else {
				lines.push(`    ${yamlKey(token)}: ${yamlString(value as string)}`);
			}
		}
	}
	lines.push(
		"---",
		"",
		`# ${manifest.title}`,
		"",
		manifest.description,
		"",
		"## Guide",
		"",
		manifest.guide,
		"",
		"## Rules",
		"",
		`- Forbidden utilities: ${manifest.rules.forbidUtilities.join(", ") || "none"}.`,
		`- Allowed forbidden utility variants: ${manifest.rules.allowForbiddenUnder.join(", ") || "none"}.`,
		"- Inline styles are allowed only for theme CSS variables.",
		"",
		"## Components",
		"",
	);
	for (const component of manifest.components) {
		lines.push(`### ${component.name}`, "", component.intent, "");
	}
	return `${lines.join("\n")}\n`;
}

function yamlString(value: string): string {
	return JSON.stringify(value);
}

function yamlKey(value: string): string {
	return JSON.stringify(value);
}
