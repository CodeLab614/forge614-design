import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { readFile, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { checkSource, loadCheckContext } from "../check";
import { findProjectRoot } from "../hooks/run";
import { addComponent } from "../install/add";
import { safeProjectPath } from "../install/safe-project-path";
import { readLock } from "../lock";
import { packageManagerCommand } from "../package-manager";

const cliPackage = JSON.parse(
	readFileSync(resolve(import.meta.dirname, "../../package.json"), "utf8"),
) as { version: string };
const serverInfo = { name: "forge614-design", version: cliPackage.version };
const noArgs = z.object({});
const slugInput = z.object({
	slug: z.string().min(1).describe("Installed theme component slug"),
});
const intentInput = z.object({
	intent: z.string().min(1).describe("Interface need to search for"),
});
const pathInput = z.object({
	path: z.string().min(1).describe("Project-relative source file path"),
});
const stopWords = new Set([
	"a",
	"an",
	"and",
	"are",
	"as",
	"at",
	"be",
	"before",
	"build",
	"by",
	"create",
	"do",
	"for",
	"from",
	"how",
	"i",
	"in",
	"interface",
	"is",
	"it",
	"make",
	"me",
	"of",
	"on",
	"or",
	"please",
	"the",
	"this",
	"to",
	"use",
	"we",
	"what",
	"when",
	"with",
	"you",
]);

type ToolResult = {
	content: [{ type: "text"; text: string }];
	isError?: boolean;
};

function textResult(value: unknown): ToolResult {
	return { content: [{ type: "text", text: JSON.stringify(value) }] };
}

function errorResult(error: unknown): ToolResult {
	const message = safeError(error).message;
	return { isError: true, content: [{ type: "text", text: message }] };
}

function tokenize(value: string): string[] {
	return (
		value
			.normalize("NFKD")
			.replace(/[\u0300-\u036f]/g, "")
			.toLocaleLowerCase("en")
			.match(/[\p{L}\p{N}]+/gu)
			?.filter((word) => word.length > 1 && !stopWords.has(word)) ?? []
	);
}

function componentImportPath(cwd: string, theme: string, slug: string): string {
	let componentAlias = "@/components";
	try {
		const config = JSON.parse(
			readFileSync(resolve(cwd, "components.json"), "utf8"),
		) as { aliases?: { components?: unknown } };
		if (typeof config.aliases?.components === "string")
			componentAlias = config.aliases.components;
	} catch {}
	return `${componentAlias.replace(/\/$/, "")}/${theme}/${slug}`;
}

function rankComponent(
	component: Record<string, unknown>,
	queryWords: string[],
): number {
	const fields = [
		{ weight: 12, value: String(component.slug ?? "") },
		{ weight: 9, value: String(component.name ?? "") },
		{ weight: 6, value: String(component.intent ?? "") },
		{
			weight: 4,
			value: Array.isArray(component.replaces)
				? component.replaces.join(" ")
				: "",
		},
	];
	const weightedFields = fields.map(({ weight, value }) => ({
		weight,
		words: tokenize(value),
	}));
	const score = queryWords.reduce((total, word) => {
		const fieldScore = Math.max(
			0,
			...weightedFields.map((field) =>
				field.words.includes(word) ? field.weight : 0,
			),
		);
		return total + fieldScore;
	}, 0);
	const hasPhrase = (words: string[]) =>
		queryWords.length <= words.length &&
		queryWords.every((word, index) => words[index] === word);
	return (
		score +
		weightedFields.reduce(
			(bonus, field) => bonus + (hasPhrase(field.words) ? field.weight : 0),
			0,
		)
	);
}

const interfaceSynonyms: Record<string, string[]> = {
	"text field": ["input"],
	"text box": ["input"],
	textbox: ["input"],
	textarea: ["input"],
	modal: ["dialog"],
	popup: ["dialog"],
	overlay: ["dialog"],
	"toggle group": ["segmented"],
	"segmented control": ["segmented"],
	action: ["button"],
	cta: ["button"],
	panel: ["card"],
	container: ["card"],
};

function expandIntent(intent: string): string[] {
	const words = tokenize(intent);
	const normalized =
		intent.toLocaleLowerCase("en").match(/[\p{L}\p{N}]+/gu) ?? [];
	const aliases = new Set<string>();
	for (const [phrase, replacements] of Object.entries(interfaceSynonyms)) {
		const phraseWords = phrase.split(" ");
		for (
			let start = 0;
			start <= normalized.length - phraseWords.length;
			start++
		) {
			if (
				phraseWords.every((word, index) => normalized[start + index] === word)
			)
				for (const replacement of replacements) aliases.add(replacement);
		}
	}
	return [...new Set([...words, ...aliases])];
}

function safeError(error: unknown, path?: string): Error {
	const code =
		typeof error === "object" && error !== null && "code" in error
			? error.code
			: undefined;
	if (path && code === "ENOENT") return new Error(`File not found: ${path}`);
	if (path && code === "EISDIR") return new Error(`Not a file: ${path}`);
	const message = error instanceof Error ? error.message : String(error);
	return new Error(message.replaceAll(/(^|[\s:'"`])\/[^\s:'"`]+/g, "$1<path>"));
}

async function getContext(cwd: string) {
	const projectRoot = await findProjectRoot(cwd);
	if (!projectRoot)
		throw new Error("No theme is installed; run forge614-design init first.");
	try {
		const context = await loadCheckContext(projectRoot);
		return { projectRoot, context };
	} catch (error) {
		if (
			error instanceof Error &&
			error.message.includes("theme is not installed")
		)
			throw new Error("No theme is installed; run forge614-design init first.");
		throw error;
	}
}

export async function createMcpServer(
	cwd: string,
	dependencies: {
		installPackages?: (cwd: string) => (packages: string[]) => Promise<void>;
	} = {},
): Promise<McpServer> {
	const server = new McpServer(serverInfo, { capabilities: { tools: {} } });
	const guarded = async (handler: () => Promise<ToolResult>) => {
		try {
			return await handler();
		} catch (error) {
			return errorResult(error);
		}
	};

	server.registerTool(
		"list_components",
		{
			description:
				"Before choosing a component, list this theme's available components.",
			inputSchema: noArgs,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
		},
		() =>
			guarded(async () => {
				const { projectRoot, context } = await getContext(cwd);
				return textResult({
					theme: context.manifest.name,
					components: context.manifest.components.map((component) => ({
						slug: component.slug,
						name: component.name,
						intent: component.intent,
						importPath: componentImportPath(
							projectRoot,
							context.manifest.name,
							component.slug,
						),
					})),
				});
			}),
	);
	server.registerTool(
		"get_component",
		{
			description:
				"Before using a component, read its complete contract and example.",
			inputSchema: slugInput,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
		},
		({ slug }) =>
			guarded(async () => {
				const { projectRoot, context } = await getContext(cwd);
				const component = context.manifest.components.find(
					(item) => item.slug === slug,
				);
				if (!component) {
					const slugs = context.manifest.components
						.map((item) => item.slug)
						.join(", ");
					throw new Error(
						`Unknown component "${slug}". Valid slugs: ${slugs}.`,
					);
				}
				return textResult({
					...component,
					variants: component.variants ?? {},
					importPath: componentImportPath(
						projectRoot,
						context.manifest.name,
						component.slug,
					),
				});
			}),
	);
	server.registerTool(
		"find_component",
		{
			description:
				"Before creating any interface, find a component that covers the need.",
			inputSchema: intentInput,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
		},
		({ intent }) =>
			guarded(async () => {
				const { projectRoot, context } = await getContext(cwd);
				const words = expandIntent(intent);
				const scored = context.manifest.components
					.map((component) => ({
						component,
						score: words.length
							? rankComponent(
									component as unknown as Record<string, unknown>,
									words,
								)
							: 0,
					}))
					.filter(({ score }) => score > 0)
					.sort(
						(left, right) =>
							right.score - left.score ||
							left.component.slug.localeCompare(right.component.slug, "en"),
					);
				if (!scored.length)
					return textResult({
						matches: [],
						message: `No component in theme ${context.manifest.name} covers this; tell the user instead of building one.`,
					});
				return textResult({
					matches: scored.map(({ component, score }) => ({
						slug: component.slug,
						name: component.name,
						intent: component.intent,
						replaces: component.replaces,
						importPath: componentImportPath(
							projectRoot,
							context.manifest.name,
							component.slug,
						),
						relevance: score,
					})),
				});
			}),
	);
	server.registerTool(
		"get_rules",
		{
			description:
				"Before styling an interface, read the installed theme rules and tokens.",
			inputSchema: noArgs,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
		},
		() =>
			guarded(async () => {
				const { projectRoot, context } = await getContext(cwd);
				const rulesPath = await safeProjectPath(
					projectRoot,
					".agents/forge614-design/rules.md",
				);
				let rulesMarkdown: string;
				try {
					rulesMarkdown = await readFile(rulesPath, "utf8");
				} catch (error) {
					if ((error as NodeJS.ErrnoException).code === "ENOENT")
						throw new Error(
							"Theme rules are missing; run forge614-design doctor.",
						);
					throw safeError(error);
				}
				return textResult({
					theme: context.manifest.name,
					rulesMarkdown,
					rules: context.manifest.rules,
					tokens: context.manifest.tokens,
				});
			}),
	);
	server.registerTool(
		"check_file",
		{
			description:
				"Before accepting a source edit, check that file against the installed theme.",
			inputSchema: pathInput,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				openWorldHint: false,
			},
		},
		({ path }) =>
			guarded(async () => {
				const { projectRoot, context } = await getContext(cwd);
				let relativePath = path;
				if (isAbsolute(path)) {
					let absolutePath = resolve(path);
					try {
						absolutePath = await realpath(absolutePath);
					} catch {}
					relativePath = relative(projectRoot, absolutePath).replaceAll(
						"\\",
						"/",
					);
					if (
						relativePath === ".." ||
						relativePath.startsWith(`..${sep}`) ||
						isAbsolute(relativePath)
					)
						throw new Error("Path resolves outside the project.");
				}
				const safePath = await safeProjectPath(projectRoot, relativePath);
				let content: string;
				try {
					content = await readFile(safePath, "utf8");
				} catch (error) {
					throw safeError(error, relativePath);
				}
				return textResult({
					violations: checkSource(
						relativePath.replaceAll("\\", "/"),
						content,
						context,
					),
				});
			}).catch((error) => errorResult(safeError(error))),
	);
	server.registerTool(
		"add",
		{
			description:
				"When a needed theme component is missing from the project, install it without overwriting files.",
			inputSchema: slugInput,
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				idempotentHint: true,
			},
		},
		({ slug }) =>
			guarded(async () => {
				const { projectRoot } = await getContext(cwd);
				await addComponent(projectRoot, slug, {
					resolveConflict: (file) => {
						throw new Error(
							`File conflict: ${file}. Resolve it manually before adding the component; no files were overwritten.`,
						);
					},
					installPackages: (
						dependencies.installPackages ?? installPackagesInProject
					)(projectRoot),
				});
				return textResult({ added: slug });
			}),
	);
	return server;
}

function installPackagesInProject(cwd: string) {
	return async (packages: string[]) => {
		if (!(await readLock(cwd)))
			throw new Error("No theme is installed; run forge614-design init first.");
		const [executable, commandArgs] = packageManagerCommand(cwd, packages);
		await new Promise<void>((resolvePromise, reject) => {
			const child = spawn(executable, commandArgs, {
				cwd,
				stdio: ["ignore", "ignore", "inherit"],
			});
			let settled = false;
			const timer = setTimeout(
				() => {
					if (settled) return;
					settled = true;
					child.kill("SIGTERM");
					const command = [executable, ...commandArgs].join(" ");
					reject(
						new Error(
							`Package installation timed out after 5 minutes. Retry with: ${command}`,
						),
					);
				},
				5 * 60 * 1000,
			);
			child.once("error", (error) => {
				if (settled) return;
				settled = true;
				clearTimeout(timer);
				reject(error);
			});
			child.once("close", (code) => {
				if (settled) return;
				settled = true;
				clearTimeout(timer);
				if (code === 0) resolvePromise();
				else
					reject(
						new Error(
							`${executable} failed to install component dependencies (exit ${code ?? "signal"}).`,
						),
					);
			});
		});
	};
}

export async function startMcpServer(cwd: string): Promise<void> {
	const server = await createMcpServer(cwd);
	await server.connect(new StdioServerTransport());
}
