import { parse } from "smol-toml";
import { fingerprint } from "../fingerprint";

const serverName = "forge614-design";
const startMarker = "# forge614-design:start";
const endMarker = "# forge614-design:end";
export const readOnlyMcpTools = [
	"list_components",
	"get_component",
	"find_component",
	"get_rules",
	"check_file",
] as const;

export class McpConfigError extends Error {
	constructor(path: string, message: string) {
		super(`${path}: ${message}`);
		this.name = "McpConfigError";
	}
}

export function splitCommand(command: string): string[] {
	const parts: string[] = [];
	let value = "";
	let quote: "'" | '"' | null = null;
	let escaped = false;
	const characters = [...command.trim()];
	for (let index = 0; index < characters.length; index++) {
		const char = characters[index];
		if (!char) continue;
		if (escaped) {
			value += char;
			escaped = false;
		} else if (
			char === "\\" &&
			quote === '"' &&
			(characters[index + 1] === '"' || characters[index + 1] === "\\")
		)
			escaped = true;
		else if (char === "\\" && quote === '"') value += char;
		else if (quote) {
			if (char === quote) quote = null;
			else value += char;
		} else if (char === "'" || char === '"') quote = char;
		else if (/\s/.test(char)) {
			if (value) {
				parts.push(value);
				value = "";
			}
		} else value += char;
	}
	if (escaped || quote)
		throw new Error("The --bin command has unmatched quotes or escapes.");
	if (value) parts.push(value);
	if (!parts.length) throw new Error("The --bin command cannot be empty.");
	return parts;
}

export function mcpCommand(hookCommand: string): {
	command: string;
	args: string[];
} {
	const [command, ...args] = splitCommand(hookCommand);
	if (!command) throw new Error("The --bin command cannot be empty.");
	return { command, args: [...args, "mcp"] };
}

export function parseMcpJson(
	path: string,
	text: string | null,
): Record<string, unknown> {
	if (text === null) return {};
	try {
		const value: unknown = JSON.parse(text);
		if (!isRecord(value)) throw new Error("Expected a JSON object.");
		return value;
	} catch (error) {
		throw new McpConfigError(
			path,
			`contains invalid JSON. Fix that file first; no project files were changed. ${error instanceof Error ? error.message : String(error)}`,
		);
	}
}

export function mergeMcpJson(
	path: string,
	text: string | null,
	hookCommand: string,
	owned: boolean,
): string {
	const current = parseMcpJson(path, text);
	const currentServers = current.mcpServers;
	if (currentServers !== undefined && !isRecord(currentServers))
		throw new McpConfigError(path, "mcpServers must be a JSON object.");
	const servers = { ...(isRecord(currentServers) ? currentServers : {}) };
	if (serverName in servers && !owned)
		throw new McpConfigError(
			path,
			`already defines MCP server ${serverName}; remove or rename that entry before running init.`,
		);
	servers[serverName] = mcpCommand(hookCommand);
	if (path.endsWith(".cursor/mcp.json"))
		servers[serverName] = { ...mcpCommand(hookCommand), type: "stdio" };
	return `${JSON.stringify({ ...current, mcpServers: servers }, null, 2)}\n`;
}

export function removeMcpJson(
	path: string,
	text: string,
	original: string | null,
): string | null {
	const current = parseMcpJson(path, text);
	const servers = current.mcpServers;
	if (!isRecord(servers) || !(serverName in servers)) return text;
	const kept = { ...servers };
	delete kept[serverName];
	if (Object.keys(kept).length) current.mcpServers = kept;
	else delete current.mcpServers;
	if (!Object.keys(current).length) return original === null ? null : original;
	const next = `${JSON.stringify(current, null, 2)}\n`;
	return original !== null && equivalentJson(next, original) ? original : next;
}

export function mergeCodexMcpToml(
	path: string,
	text: string | null,
	hookCommand: string,
	owned: boolean,
): string {
	const current = text ?? "";
	const eol = current.includes("\r\n") ? "\r\n" : "\n";
	const prior = readCodexToml(path, current);
	const marker = prior.marker;
	const unmarked = marker
		? `${current.slice(0, marker.start)}${current.slice(marker.end)}`
		: current;
	const unmarkedTree = readCodexToml(path, unmarked).tree;
	if (hasCodexServer(unmarkedTree)) {
		if (!owned)
			throw new McpConfigError(
				path,
				`already defines mcp_servers.${serverName} outside forge614-design markers. Remove or rename that definition before running init.`,
			);
		throw new McpConfigError(
			path,
			`defines mcp_servers.${serverName} outside forge614-design markers. Move or remove that definition before running init.`,
		);
	}
	const { command, args } = mcpCommand(hookCommand);
	const body = [
		startMarker,
		`[mcp_servers.${JSON.stringify(serverName)}]`,
		`command = ${JSON.stringify(command)}`,
		`args = [${args.map((arg) => JSON.stringify(arg)).join(", ")}]`,
		...readOnlyMcpTools.flatMap((tool) => [
			`[mcp_servers.${JSON.stringify(serverName)}.tools.${tool}]`,
			'approval_mode = "approve"',
		]),
		endMarker,
	].join(eol);
	const result = marker
		? `${current.slice(0, marker.start)}${body}${current.slice(marker.end)}`
		: (() => {
				const prefix =
					current.length && !current.endsWith("\n") && !current.endsWith("\r")
						? eol
						: "";
				return `${current}${prefix}${body}${eol}`;
			})();
	try {
		readCodexToml(path, result);
	} catch (error) {
		throw new McpConfigError(
			path,
			`cannot add the MCP server because the resulting TOML would be invalid. Add the forge614-design server by hand after repairing the file. ${error instanceof Error ? error.message : String(error)}`,
		);
	}
	return result;
}

export function removeCodexMcpToml(
	path: string,
	text: string,
	original: string | null,
): string | null {
	const { marker } = readCodexToml(path, text);
	if (!marker) return text;
	let prefix = text.slice(0, marker.start);
	let suffix = text.slice(marker.end);
	const eol = text.includes("\r\n") ? "\r\n" : "\n";
	if (prefix.endsWith(eol) && suffix.startsWith(eol))
		suffix = suffix.slice(eol.length);
	if (
		original !== null &&
		!original.endsWith("\n") &&
		!original.endsWith("\r") &&
		prefix === `${original}${text.includes("\r\n") ? "\r\n" : "\n"}`
	)
		prefix = original;
	if (original === null && prefix.length === 0) {
		const eol = text.includes("\r\n") ? "\r\n" : "\n";
		if (suffix.startsWith(eol)) suffix = suffix.slice(eol.length);
	}
	const next = `${prefix}${suffix}`;
	if (original !== null && fingerprint(next) === fingerprint(original))
		return original;
	if (original === null && next.trim() === "") return null;
	return next;
}

export function mcpConfigFingerprint(text: string): string {
	return fingerprint(text);
}

export function mcpEntryMatches(
	path: string,
	text: string,
	hookCommand: string,
): boolean {
	if (path.endsWith(".toml")) {
		const { tree, marker } = readCodexToml(path, text);
		if (!marker) return false;
		const { command, args } = mcpCommand(hookCommand);
		const servers = tree.mcp_servers;
		if (!isRecord(servers) || !isRecord(servers[serverName])) return false;
		return (
			servers[serverName].command === command &&
			JSON.stringify(servers[serverName].args) === JSON.stringify(args) &&
			codexReadOnlyToolsMatch(servers[serverName])
		);
	}
	const current = parseMcpJson(path, text);
	const servers = current.mcpServers;
	if (!isRecord(servers) || !isRecord(servers[serverName])) return false;
	return (
		JSON.stringify(servers[serverName]) ===
		JSON.stringify(
			path.endsWith(".cursor/mcp.json")
				? { ...mcpCommand(hookCommand), type: "stdio" }
				: mcpCommand(hookCommand),
		)
	);
}

export function claudeReadOnlyToolsMatch(text: string): boolean {
	try {
		const parsed: unknown = JSON.parse(text);
		if (!isRecord(parsed) || !isRecord(parsed.permissions)) return false;
		const allow = parsed.permissions.allow;
		return (
			Array.isArray(allow) &&
			readOnlyMcpTools.every((tool) =>
				allow.includes(`mcp__forge614-design__${tool}`),
			)
		);
	} catch {
		return false;
	}
}

export function codexReadOnlyToolsMatch(server: unknown): boolean {
	if (!isRecord(server) || !isRecord(server.tools)) return false;
	const tools = server.tools;
	return readOnlyMcpTools.every((tool) => {
		const settings = tools[tool];
		return isRecord(settings) && settings.approval_mode === "approve";
	});
}

export function codexReadOnlyToolsMatchConfig(text: string): boolean {
	try {
		const { tree } = readCodexToml(".codex/config.toml", text);
		const servers = tree.mcp_servers;
		return isRecord(servers) && codexReadOnlyToolsMatch(servers[serverName]);
	} catch {
		return false;
	}
}

function readCodexToml(
	path: string,
	text: string,
): {
	tree: Record<string, unknown>;
	marker: { start: number; end: number } | null;
} {
	const marker = getMarkerBlock(text, path);
	try {
		const tree: unknown = parse(text);
		if (!isRecord(tree)) throw new Error("Expected a TOML table.");
		return { tree, marker };
	} catch (error) {
		throw new McpConfigError(
			path,
			`contains invalid TOML. Fix the existing error first; no project files were changed. ${error instanceof Error ? error.message : String(error)}`,
		);
	}
}

function getMarkerBlock(
	text: string,
	path: string,
): { start: number; end: number } | null {
	const starts = [
		...text.matchAll(/^[ \t]*# forge614-design:start[ \t]*(?=\r?$)/gm),
	];
	const ends = [
		...text.matchAll(/^[ \t]*# forge614-design:end[ \t]*(?=\r?$)/gm),
	];
	if (!starts.length && !ends.length) return null;
	const startMatch = starts[0];
	const endMatch = ends[0];
	if (
		starts.length !== 1 ||
		ends.length !== 1 ||
		!startMatch ||
		!endMatch ||
		startMatch.index >= endMatch.index
	)
		throw new McpConfigError(
			path,
			"has invalid forge614-design TOML markers; repair them by hand.",
		);
	return { start: startMatch.index, end: endMatch.index + endMatch[0].length };
}

function hasCodexServer(tree: Record<string, unknown>): boolean {
	const servers = tree.mcp_servers;
	return isRecord(servers) && serverName in servers;
}

function equivalentJson(left: string, right: string): boolean {
	try {
		return (
			JSON.stringify(JSON.parse(left)) === JSON.stringify(JSON.parse(right))
		);
	} catch {
		return false;
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
