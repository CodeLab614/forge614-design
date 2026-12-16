import { readFile } from "node:fs/promises";
import { resolveProjectPath } from "./protected";

export type PatchFile = {
	from: string;
	to: string;
	content: string | null;
	unreadable?: boolean;
};

export type PatchHeader = Pick<PatchFile, "from" | "to"> & {
	kind: "Add" | "Update" | "Delete";
};

export function codexPatchHeaders(patch: string): PatchHeader[] {
	const lines = normalizeLines(patch);
	const headers: PatchHeader[] = [];
	for (let index = 0; index < lines.length; index++) {
		const parsed = parseHeader(lines[index] ?? "");
		if (!parsed || parsed.kind === "Move") continue;
		let to = parsed.path;
		if (parsed.kind === "Update") {
			const move = parseHeader(lines[index + 1] ?? "");
			if (move?.kind === "Move") {
				to = move.path;
				index++;
			}
		}
		headers.push({ kind: parsed.kind, from: parsed.path, to });
	}
	return headers;
}

export async function applyCodexPatch(
	cwd: string,
	patch: string,
	headers = codexPatchHeaders(patch),
): Promise<PatchFile[] | null> {
	const lines = normalizeLines(patch);
	const files: PatchFile[] = [];
	let headerIndex = 0;
	let index = 0;
	while (index < lines.length) {
		const parsed = parseHeader(lines[index] ?? "");
		if (!parsed || parsed.kind === "Move") {
			index++;
			continue;
		}
		const header = headers[headerIndex++];
		if (!header) return null;
		index++;
		if (parsed.kind === "Update") {
			const move = parseHeader(lines[index] ?? "");
			if (move?.kind === "Move") index++;
		}
		if (parsed.kind === "Delete") {
			files.push({ from: header.from, to: header.to, content: null });
			continue;
		}
		let content = "";
		if (parsed.kind === "Update") {
			const target = await resolveProjectPath(cwd, header.from);
			if (!target) {
				files.push({
					from: header.from,
					to: header.to,
					content: null,
					unreadable: true,
				});
				index = nextHeader(lines, index);
				continue;
			}
			try {
				content = (await readFile(target.absolute, "utf8")).replaceAll(
					"\r",
					"",
				);
			} catch {
				files.push({
					from: header.from,
					to: header.to,
					content: null,
					unreadable: true,
				});
				index = nextHeader(lines, index);
				continue;
			}
		}
		const sourceLines = content.split("\n");
		let cursor = 0;
		let failed = false;
		while (index < lines.length && !isFileHeader(lines[index] ?? "")) {
			const line = lines[index] ?? "";
			if (line.startsWith("*** End Patch")) break;
			if (line.startsWith("@@") || line.startsWith("\\ No newline")) {
				index++;
				continue;
			}
			if (line.startsWith(" ")) {
				const value = line.slice(1);
				if (parsed.kind === "Update") {
					const at = sourceLines.indexOf(value, cursor);
					if (at < 0) {
						failed = true;
						break;
					}
					cursor = at + 1;
				} else sourceLines.splice(cursor++, 0, value);
			} else if (line.startsWith("-")) {
				const value = line.slice(1);
				const at = sourceLines.indexOf(value, cursor);
				if (at < 0) {
					failed = true;
					break;
				}
				sourceLines.splice(at, 1);
				cursor = at;
			} else if (line.startsWith("+")) {
				sourceLines.splice(cursor++, 0, line.slice(1));
			} else if (line === "") {
				// Empty lines inside hunks are context, matching Codex apply_patch behavior.
				const at = sourceLines.indexOf("", cursor);
				if (parsed.kind === "Update" && at < 0) {
					failed = true;
					break;
				}
				if (parsed.kind === "Update") cursor = at + 1;
				else sourceLines.splice(cursor++, 0, "");
			} else {
				failed = true;
				break;
			}
			index++;
		}
		if (failed) index = nextHeader(lines, index);
		files.push({
			from: header.from,
			to: header.to,
			content: failed ? null : sourceLines.join("\n"),
			...(failed ? { unreadable: true } : {}),
		});
	}
	return files.length ? files : null;
}

function normalizeLines(value: string): string[] {
	return value.replaceAll("\r", "").split("\n");
}
function parseHeader(
	value: string,
): { kind: PatchHeader["kind"] | "Move"; path: string } | undefined {
	const match = value.match(
		/^\s*\*\*\*\s+(Add File|Update File|Delete File|Move to):\s*(.*?)\s*$/,
	);
	const kind = match?.[1];
	const path = match?.[2]?.trim();
	if (!kind || !path) return undefined;
	const normalizedKind =
		kind === "Move to"
			? "Move"
			: (kind.replace(" File", "") as PatchHeader["kind"]);
	return { kind: normalizedKind, path };
}
function isFileHeader(value: string): boolean {
	const parsed = parseHeader(value);
	return Boolean(parsed && parsed.kind !== "Move");
}
function nextHeader(lines: string[], index: number): number {
	let cursor = index;
	while (cursor < lines.length && !isFileHeader(lines[cursor] ?? "")) cursor++;
	return cursor;
}
