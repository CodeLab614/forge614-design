export const START_MARKER = "<!-- forge614-design:start -->";
export const END_MARKER = "<!-- forge614-design:end -->";

export function renderManagedBlock(theme: string, version: string): string {
	return [
		START_MARKER,
		`Use the ${theme} theme, version ${version}.`,
		"Use only this theme's tokens and components. Do not use arbitrary values, literal colors, or standalone styles.",
		"Before creating interface, check the component catalog and use a matching theme component.",
		'If no theme component covers the request, tell the user and ask before using a substitute, including native controls such as `type="date"` or `<select>`.',
		"If forge614-design MCP tools are available, use `find_component` before creating interface.",
		"`forge614-design check` blocks violations.",
		"Read `.agents/forge614-design/DESIGN.md`, `.agents/forge614-design/rules.md`, `.agents/forge614-design/catalog.json`, and `.agents/forge614-design/theme.json`.",
		END_MARKER,
	].join("\n");
}

export function upsertManagedBlock(text: string | null, block: string): string {
	if (text === null || text.length === 0) return block;
	const eol = text.includes("\r\n") ? "\r\n" : "\n";
	const markers = managedMarkers(text);
	if (markers.starts.length > 1 || markers.ends.length > 1)
		throw new Error(
			"AGENTS.md has duplicate forge614-design managed blocks; remove duplicates by hand.",
		);
	if (markers.starts.length || markers.ends.length) {
		const start = markers.starts[0];
		const end = markers.ends[0];
		if (start === undefined || end === undefined || end < start)
			throw new Error(
				"AGENTS.md has an incomplete forge614-design managed block; repair its markers by hand.",
			);
		const replaceEnd = end + END_MARKER.length;
		return `${text.slice(0, start)}${block.replaceAll("\n", eol)}${text.slice(replaceEnd)}`;
	}
	const prefix = text.endsWith("\n") || text.endsWith("\r") ? "" : eol;
	return `${text}${prefix}${block.replaceAll("\n", eol)}`;
}

export function removeManagedBlock(text: string): string | null {
	const markers = managedMarkers(text);
	if (!markers.starts.length && !markers.ends.length)
		return text.length ? text : null;
	const start = markers.starts[0];
	const end = markers.ends[0];
	if (
		markers.starts.length !== 1 ||
		markers.ends.length !== 1 ||
		start === undefined ||
		end === undefined ||
		end < start
	)
		throw new Error(
			"AGENTS.md has invalid forge614-design managed markers; repair them by hand.",
		);
	const result = `${text.slice(0, start)}${text.slice(end + END_MARKER.length)}`;
	return result.length ? result : null;
}

export function ensureClaudeImport(text: string): string {
	if (hasClaudeImport(text)) return text;
	const eol = text.includes("\r\n") ? "\r\n" : "\n";
	return `${text}${text.length && !text.endsWith("\n") ? eol : ""}@AGENTS.md${text.includes("\n") ? eol : ""}`;
}

export function hasClaudeImport(text: string): boolean {
	return /^\s*@(?:\.\/)?AGENTS\.md\s*$/m.test(withoutFencedCode(text));
}

export function removeClaudeImport(text: string): string {
	let fence: { char: string; length: number } | null = null;
	return text
		.split(/(?<=\n)/)
		.filter((line) => {
			const codeFence = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
			if (fence) {
				if (
					codeFence &&
					codeFence[0] === fence.char &&
					codeFence.length >= fence.length
				)
					fence = null;
				return true;
			}
			if (codeFence) {
				fence = { char: codeFence.charAt(0), length: codeFence.length };
				return true;
			}
			return !/^\s*@(?:\.\/)?AGENTS\.md\s*\r?\n?$/.test(line);
		})
		.join("");
}

export function managedBlockContent(text: string): string | null {
	const markers = managedMarkers(text);
	if (!markers.starts.length && !markers.ends.length) return null;
	const start = markers.starts[0];
	const end = markers.ends[0];
	if (
		markers.starts.length !== 1 ||
		markers.ends.length !== 1 ||
		start === undefined ||
		end === undefined ||
		end < start
	)
		throw new Error(
			"AGENTS.md has invalid forge614-design managed markers; repair them by hand.",
		);
	return text.slice(start, end + END_MARKER.length);
}

function managedMarkers(text: string): { starts: number[]; ends: number[] } {
	const result = { starts: [] as number[], ends: [] as number[] };
	let offset = 0;
	let fence: { char: string; length: number } | null = null;
	for (const line of text.matchAll(/[^\n]*(?:\n|$)/g)) {
		const value = line[0].replace(/\r?\n$/, "");
		const marker = /^\s*(<!-- forge614-design:(?:start|end) -->)/.exec(
			value,
		)?.[1];
		const codeFence = /^\s*(`{3,}|~{3,})/.exec(value)?.[1];
		if (fence) {
			if (
				codeFence &&
				codeFence[0] === fence.char &&
				codeFence.length >= fence.length
			)
				fence = null;
		} else if (codeFence)
			fence = { char: codeFence.charAt(0), length: codeFence.length };
		else if (marker)
			(marker === START_MARKER ? result.starts : result.ends).push(
				offset + value.indexOf(marker),
			);
		offset += line[0].length;
	}
	return result;
}

function withoutFencedCode(text: string): string {
	let fence: { char: string; length: number } | null = null;
	return text
		.split(/(?<=\n)/)
		.map((line) => {
			const codeFence = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
			if (fence) {
				if (
					codeFence &&
					codeFence[0] === fence.char &&
					codeFence.length >= fence.length
				)
					fence = null;
				return "";
			}
			if (codeFence) {
				fence = { char: codeFence.charAt(0), length: codeFence.length };
				return "";
			}
			return line;
		})
		.join("");
}
