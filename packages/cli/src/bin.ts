#!/usr/bin/env bun
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import * as p from "@clack/prompts";
import { checkProject, loadCheckContext } from "./check";
import { doctor } from "./doctor";
import { detectAgents } from "./hooks/detect";
import { runHook } from "./hooks/run";
import { addComponent } from "./install/add";
import { initTheme } from "./install/init";
import { removeTheme } from "./install/remove";
import { projectStatus } from "./install/status";
import { updateTheme } from "./install/update";
import type { AgentId } from "./lock";

const availableCommands =
	"Available commands: init, add, check, status, update, remove, hook, doctor.";
const registryDefault = "http://localhost:3001/r";

export async function runCli(
	args = process.argv.slice(2),
	dependencies: {
		installPackages?: (cwd: string) => (packages: string[]) => Promise<void>;
	} = {},
): Promise<number> {
	const [command, ...input] = args;
	if (
		!command ||
		![
			"init",
			"add",
			"check",
			"status",
			"update",
			"remove",
			"hook",
			"doctor",
		].includes(command)
	) {
		console.error(
			`${command ? `Unknown command "${command}". ` : ""}${availableCommands}`,
		);
		return 1;
	}
	let values: ReturnType<typeof parseArgs>["values"];
	let positionals: string[];
	try {
		({ values, positionals } = parseArgs({
			args: input,
			allowPositionals: true,
			strict: true,
			options: {
				cwd: { type: "string" },
				registry: { type: "string" },
				agent: { type: "string", multiple: true },
				all: { type: "boolean" },
				yes: { type: "boolean", short: "y" },
				bin: { type: "string" },
				json: { type: "boolean" },
			},
		}));
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		return 1;
	}
	const cwd = resolve(
		typeof values.cwd === "string" ? values.cwd : process.cwd(),
	);
	const registryWasProvided = typeof values.registry === "string";
	const registry = registryWasProvided
		? (values.registry as string)
		: registryDefault;
	try {
		if (command === "hook") {
			const agent = positionals[0] as AgentId;
			const event = positionals[1] as "pre-edit" | "post-edit" | "stop";
			if (
				!["claude-code", "codex", "cursor"].includes(agent) ||
				!["pre-edit", "post-edit", "stop"].includes(event)
			)
				throw new Error(
					"Usage: forge614-design hook <claude-code|codex|cursor> <pre-edit|post-edit|stop>.",
				);
			const result = await runHook(agent, event, await readStdin(), cwd);
			if (result.stderr) process.stderr.write(result.stderr);
			if (result.stdout) process.stdout.write(`${result.stdout}\n`);
			return result.exitCode;
		}
		if (command === "doctor") {
			const result = await doctor(cwd);
			if (values.json) console.log(JSON.stringify(result, null, 2));
			else {
				for (const agent of result.agents)
					console.log(
						`${agent.id}: ${agent.level} (${agent.installed ? "installed" : "missing or modified"}${agent.trusted === undefined ? "" : agent.trusted ? ", trusted" : ", needs /hooks approval"})`,
					);
				for (const issue of result.issues) console.error(issue);
				if (result.ok) console.log("forge614-design is healthy.");
			}
			return result.ok ? 0 : 1;
		}
		if (command === "init") {
			const theme = positionals[0];
			if (!theme) throw new Error("Usage: forge614-design init <theme>.");
			let agents = values.all
				? ["claude-code", "codex", "cursor"]
				: ((values.agent ?? []) as string[]);
			if (!values.all && !values.agent) {
				const detected = await detectAgents(cwd, process.env.HOME ?? cwd);
				if (process.stdin.isTTY && !values.yes) {
					const chosen = await p.multiselect({
						message: "Select agents to configure",
						options: ["claude-code", "codex", "cursor"].map((value) => ({
							value,
							label: value,
							hint: detected.includes(value as AgentId)
								? "detected"
								: undefined,
						})),
						initialValues: detected,
					});
					if (p.isCancel(chosen)) throw new Error("Agent selection cancelled.");
					agents = chosen as string[];
				} else {
					agents = detected;
					if (!agents.length)
						throw new Error(
							"No supported agents were detected. Choose one with --agent <claude-code|codex|cursor> or use --all.",
						);
				}
			}
			for (const agent of agents)
				if (!["claude-code", "codex", "cursor"].includes(agent))
					throw new Error(`Unknown agent "${agent}".`);
			const lock = await initTheme({
				cwd,
				theme,
				registry,
				agents: agents as AgentId[],
				hookCommand:
					typeof values.bin === "string" ? values.bin : "npx forge614-design",
				resolveConflict: conflictResolver(Boolean(values.yes)),
				resolve: customizedResolver(Boolean(values.yes)),
				installPackages:
					dependencies.installPackages?.(cwd) ?? installPackagesInProject(cwd),
			});
			console.log(`Installed ${lock.theme} ${lock.themeVersion}.`);
			if (lock.agents.includes("codex"))
				console.log(
					"Codex hooks require review and trust in the Codex CLI with /hooks before they run.",
				);
			console.log(
				"Add `forge614-design check` to your CI or pre-commit hook to enforce the theme outside agent sessions.",
			);
			return 0;
		}
		if (command === "add") {
			const slug = positionals[0];
			if (!slug) throw new Error("Usage: forge614-design add <slug>.");
			await addComponent(cwd, slug, {
				...(registryWasProvided ? { registry } : {}),
				resolveConflict: conflictResolver(Boolean(values.yes)),
				installPackages:
					dependencies.installPackages?.(cwd) ?? installPackagesInProject(cwd),
			});
			console.log(`Added ${slug}.`);
			return 0;
		}
		if (command === "status") {
			const status = await projectStatus(cwd);
			if (values.json) console.log(JSON.stringify(status, null, 2));
			else {
				console.log(`Theme: ${status.theme} ${status.version}`);
				if (status.customized.length)
					console.log(`Customized: ${status.customized.join(", ")}`);
				if (status.missing.length)
					console.log(`Missing: ${status.missing.join(", ")}`);
			}
			return 0;
		}
		if (command === "update") {
			const lock = await updateTheme(cwd, {
				...(registryWasProvided ? { registry } : {}),
				resolve: customizedResolver(Boolean(values.yes)),
				resolveConflict: conflictResolver(Boolean(values.yes)),
				installPackages:
					dependencies.installPackages?.(cwd) ?? installPackagesInProject(cwd),
			});
			console.log(`Updated ${lock.theme} ${lock.themeVersion}.`);
			return 0;
		}
		if (command === "remove") {
			await removeTheme(cwd, {
				yes: Boolean(values.yes),
				resolve: async (file, diff) => {
					if (values.yes || !process.stdin.isTTY) return false;
					const answer = await p.confirm({
						message: `Delete customized file ${file}?\n${diff}`,
						initialValue: false,
					});
					return !p.isCancel(answer) && answer;
				},
			});
			console.log("Removed theme-managed files.");
			return 0;
		}
		const context = await loadCheckContext(cwd);
		const paths = positionals.map((path) => resolve(cwd, path));
		const result = await checkProject(
			context,
			paths.length ? paths : undefined,
		);
		if (values.json) console.log(JSON.stringify(result, null, 2));
		else {
			for (const violation of result.violations)
				console.error(
					`${violation.file}:${violation.line}:${violation.column} ${violation.rule}: ${violation.message} ${violation.suggestion}`,
				);
			for (const customized of result.customized)
				console.warn(`Customized: ${customized}`);
			if (!result.violations.length) console.log("No theme violations.");
		}
		return result.violations.length ? 1 : 0;
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		return 1;
	}
}

function customizedResolver(yes: boolean) {
	return async (file: string, diff: string): Promise<"keep" | "take"> => {
		if (yes || !process.stdin.isTTY) return "keep";
		const answer = await p.confirm({
			message: `Keep customized ${file}? Choose No to take the theme version.\n${diff}`,
			initialValue: true,
		});
		return p.isCancel(answer) || answer ? "keep" : "take";
	};
}

function conflictResolver(yes: boolean) {
	return async (file: string): Promise<"overwrite" | "abort"> => {
		if (yes || !process.stdin.isTTY)
			throw new Error(
				`File conflict: ${file}. Resolve it manually or rerun interactively to choose whether to overwrite.`,
			);
		const result = await p.confirm({
			message: `Overwrite ${file}?`,
			initialValue: false,
		});
		if (p.isCancel(result)) return "abort";
		return result ? "overwrite" : "abort";
	};
}

function installPackagesInProject(cwd: string) {
	return async (packages: string[]) => {
		const [executable, commandArgs] = packageManagerCommand(cwd, packages);
		const result = spawnSync(executable, commandArgs, {
			cwd,
			stdio: "inherit",
		});
		if (result.status !== 0)
			throw new Error(`${executable} failed to install theme dependencies.`);
	};
}

export function packageManagerCommand(
	cwd: string,
	packages: string[],
): [string, string[]] {
	const commands: [string, string, string[]][] = [
		["bun.lock", "bun", ["add", ...packages]],
		["bun.lockb", "bun", ["add", ...packages]],
		["pnpm-lock.yaml", "pnpm", ["add", ...packages]],
		["yarn.lock", "yarn", ["add", ...packages]],
		["package-lock.json", "npm", ["install", ...packages]],
	];
	const selected = commands.find(([lockfile]) =>
		existsSync(resolve(cwd, lockfile)),
	);
	if (!selected)
		throw new Error(
			"Cannot detect the project package manager; create its lockfile and retry.",
		);
	return [selected[1], selected[2]];
}

async function readStdin(): Promise<string> {
	const chunks: Buffer[] = [];
	for await (const chunk of process.stdin)
		chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
	return Buffer.concat(chunks).toString("utf8");
}

if (import.meta.main)
	void runCli().then((code) => {
		process.exitCode = code;
	});
