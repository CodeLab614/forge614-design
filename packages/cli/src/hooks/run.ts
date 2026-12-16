import { createHash, randomUUID } from "node:crypto";
import {
	chmod,
	mkdir,
	readdir,
	readFile,
	rename,
	rm,
	rmdir,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { checkSource, loadCheckContext } from "../check";
import type { AgentId } from "../lock";
import { adapters } from "./adapters";
import { applyCodexPatch, codexPatchHeaders } from "./patch";
import { isProtectedPath, resolveProjectPath } from "./protected";
import type { HookEvent, HookRequest, HookResult } from "./types";

type SessionState = {
	files: string[];
	consecutiveBlocks: number;
	released?: boolean;
	checkProjectOnStop?: boolean;
	updatedAt: number;
};
const locks = new Map<string, Promise<boolean>>();

export async function runHook(
	agent: AgentId,
	event: HookEvent,
	stdin: string,
	cwd: string,
): Promise<{ stdout: string; stderr?: string; exitCode: number }> {
	const adapter = adapters[agent];
	let value: unknown;
	try {
		value = JSON.parse(stdin);
	} catch {
		value = {};
	}
	const raw = asRecord(value);
	const workingDirectory = await findProjectRoot(
		typeof raw.cwd === "string" ? raw.cwd : cwd,
	);
	if (!workingDirectory)
		return {
			...adapter.respond(event, { allowed: true }),
			stderr:
				"forge614-design.lock was not found from the event cwd upward; theme hooks are inactive.\n",
		};
	const eventCwd = await eventWorkingDirectory(raw.cwd, cwd, workingDirectory);
	let request = adapter.parse(event, value);
	let stderr = "";
	if (agent === "cursor" && event === "pre-edit") {
		const toolInput = asRecord(raw.tool_input);
		for (const candidate of Object.values(toolInput)) {
			if (typeof candidate !== "string" || !looksLikePath(candidate)) continue;
			const target = await resolveProjectPath(
				workingDirectory,
				resolve(eventCwd, candidate),
			);
			if (
				target &&
				(await isProtectedPath(workingDirectory, target.absolute, null))
			) {
				const blocked = adapter.respond(event, {
					allowed: false,
					message: `Protected file: ${target.relative}. Preserve the managed configuration and ask the user to change it.`,
				});
				return { ...blocked, ...(stderr ? { stderr } : {}) };
			}
		}
	}
	if (
		agent === "cursor" &&
		event === "pre-edit" &&
		request.kind === "edit" &&
		raw.tool_name === "Write" &&
		(!request.path || request.resultingContent === null)
	) {
		stderr =
			"Cursor Write tool_input fields are undocumented or missing; allowing this edit.\n";
		request = { ...request, resultingContent: null, skipContentCheck: true };
	}
	if (
		agent === "codex" &&
		event === "pre-edit" &&
		request.kind === "edit" &&
		raw.tool_name === "apply_patch" &&
		codexPatchHeaders(
			typeof asRecord(raw.tool_input).command === "string"
				? (asRecord(raw.tool_input).command as string)
				: "",
		).length === 0
	) {
		stderr +=
			"Could not identify any apply_patch file headers; allowing the operation for manual review.\n";
		request = { ...request, checkProjectOnStop: true, skipContentCheck: true };
	}
	if (
		request.kind === "edit" &&
		event === "pre-edit" &&
		request.resultingContent === null
	)
		request = await resolveProposedEdit(
			agent,
			raw,
			request,
			eventCwd,
			workingDirectory,
		);
	if (
		request.kind === "edit" &&
		event === "post-edit" &&
		agent === "codex" &&
		raw.tool_name === "apply_patch"
	) {
		const headers = codexPatchHeaders(
			typeof asRecord(raw.tool_input).command === "string"
				? (asRecord(raw.tool_input).command as string)
				: "",
		);
		request = {
			...request,
			path: headers[0]?.from ?? "",
			patchFiles: await Promise.all(
				headers.map(async ({ from, to }) => {
					const target = await resolveProjectPath(
						workingDirectory,
						resolve(eventCwd, to),
					);
					if (!target) return { from, to, content: null };
					try {
						return {
							from,
							to,
							content: await readFile(target.absolute, "utf8"),
						};
					} catch {
						return { from, to, content: null };
					}
				}),
			),
		};
	}
	if (
		request.kind === "edit" &&
		event === "post-edit" &&
		request.resultingContent === null
	) {
		const target = await resolveProjectPath(
			workingDirectory,
			resolve(eventCwd, request.path),
		);
		if (target)
			try {
				request = {
					...request,
					resultingContent: (
						await import("node:fs/promises").then(({ stat }) =>
							stat(target.absolute),
						)
					).isFile()
						? await readFile(target.absolute, "utf8")
						: null,
				};
			} catch (error) {
				stderr += `Could not load edited file: ${errorMessage(error)}\n`;
			}
	}
	let result: HookResult = { allowed: true };
	let stopWarning = "";
	if (request.kind === "edit") {
		const targets =
			request.patchFiles ??
			(request.path
				? [
						{
							from: request.path,
							to: request.path,
							content: request.resultingContent,
						},
					]
				: []);
		const violations: NonNullable<
			Extract<HookResult, { allowed: false }>["violations"]
		> = [];
		let deniedMessage = "";
		for (const item of targets) {
			for (const path of new Set([item.from, item.to])) {
				const target = await resolveProjectPath(
					workingDirectory,
					resolve(eventCwd, path),
				);
				if (!target) continue;
				if (
					event === "pre-edit" &&
					(await isProtectedPath(
						workingDirectory,
						target.absolute,
						item.content,
					))
				) {
					deniedMessage = `Protected file: ${target.relative}. Preserve the managed configuration and ask the user to change it.`;
					break;
				}
			}
			if (deniedMessage) break;
			const target = await resolveProjectPath(
				workingDirectory,
				resolve(eventCwd, item.to),
			);
			if (!target) continue;
			if (event === "pre-edit" && request.skipContentCheck) continue;
			if (item.content === null) {
				if (!item.unreadable) continue;
				const message = `Could not calculate the resulting content for ${target.relative}; the patch hunk did not match.`;
				if (
					event === "pre-edit" &&
					[".tsx", ".jsx", ".css"].includes(
						extname(target.relative).toLowerCase(),
					)
				) {
					deniedMessage = message;
					break;
				}
				stderr += `${message} Allowing this edit for manual review.\n`;
				continue;
			}
			if (
				![".tsx", ".jsx", ".css"].includes(
					extname(target.relative).toLowerCase(),
				)
			)
				continue;
			try {
				const context = await loadCheckContext(workingDirectory);
				violations.push(...checkSource(target.relative, item.content, context));
			} catch (error) {
				stderr += `Could not load theme check context; allowing edit: ${errorMessage(error)}\n`;
			}
		}
		if (deniedMessage) result = { allowed: false, message: deniedMessage };
		else if (violations.length)
			result = {
				allowed: false,
				violations,
				message: violations
					.map(
						(item) =>
							`${item.file}:${item.line} ${item.message} Suggestion: ${item.suggestion}`,
					)
					.join("\n"),
			};
		if (result.allowed || event === "post-edit") {
			const paths: string[] = [];
			for (const item of targets) {
				const target = await resolveProjectPath(
					workingDirectory,
					resolve(eventCwd, item.to),
				);
				if (target) paths.push(target.relative);
			}
			const stateId = request.sessionId ?? `project:${workingDirectory}`;
			const updated = await updateSession(
				workingDirectory,
				stateId,
				(state) => ({
					...state,
					files: [...new Set([...state.files, ...paths])].sort(),
					...(state.released ? { released: false, consecutiveBlocks: 0 } : {}),
					...(request.checkProjectOnStop ? { checkProjectOnStop: true } : {}),
				}),
			);
			if (!updated)
				stderr += "Session state lock timed out; this edit was not recorded.\n";
		}
	} else if (event === "stop") {
		if (agent === "cursor" && request.status !== "completed")
			return {
				...adapter.respond(event, { allowed: true }),
				...(stderr ? { stderr } : {}),
			};
		const stateId = request.sessionId ?? `project:${workingDirectory}`;
		const state = await readSession(workingDirectory, stateId);
		const files = state?.files ?? [];
		if (!request.sessionId || state?.checkProjectOnStop) {
			try {
				const context = await loadCheckContext(workingDirectory);
				files.push(...context.projectFiles);
			} catch (error) {
				stderr += `Could not load theme check context; allowing stop: ${errorMessage(error)}\n`;
			}
		}
		const violations: NonNullable<
			Extract<HookResult, { allowed: false }>["violations"]
		> = [];
		try {
			const context = files.length
				? await loadCheckContext(workingDirectory)
				: null;
			for (const file of files) {
				const target = await resolveProjectPath(workingDirectory, file);
				if (!target || !context) continue;
				try {
					violations.push(
						...checkSource(
							target.relative,
							await readFile(target.absolute, "utf8"),
							context,
						),
					);
				} catch (error) {
					stderr += `Could not read ${target.relative}: ${errorMessage(error)}\n`;
				}
			}
		} catch (error) {
			stderr += `Could not load theme check context; allowing stop: ${errorMessage(error)}\n`;
		}
		if (violations.length) {
			const messages = violations
				.map(
					(item) =>
						`${item.file}:${item.line} ${item.message} Suggestion: ${item.suggestion}`,
				)
				.join("\n");
			const blocked = state?.consecutiveBlocks ?? 0;
			if (state?.released) {
				result = { allowed: true };
			} else if (blocked < 3) {
				result = { allowed: false, violations, message: messages };
				const updated = await updateSession(
					workingDirectory,
					stateId,
					(current) => ({
						...current,
						consecutiveBlocks: current.consecutiveBlocks + 1,
					}),
				);
				if (!updated)
					stderr +=
						"Session state lock timed out; stop count was not recorded.\n";
			} else {
				result = { allowed: true };
				const updated = await updateSession(
					workingDirectory,
					stateId,
					(current) => ({
						...current,
						released: true,
					}),
				);
				if (!updated)
					stderr +=
						"Session state lock timed out; stop release was not recorded.\n";
				stopWarning = `Theme violations remain after three consecutive stop blocks:\n${messages}\nforge614-design check in CI is the final guarantee.`;
			}
		}
		if (!violations.length)
			await updateSession(workingDirectory, stateId, (current) => ({
				...current,
				consecutiveBlocks: 0,
				released: false,
			}));
	}
	const response = adapter.respond(event, result);
	if (stopWarning && event === "stop" && result.allowed)
		return {
			...adapter.respond(
				event,
				agent === "cursor"
					? { allowed: true }
					: { allowed: true, message: stopWarning },
			),
			stderr: `${stderr}${agent === "cursor" ? `${stopWarning}\n` : ""}`,
		};
	return { ...response, ...(stderr ? { stderr } : {}) };
}

async function resolveProposedEdit(
	agent: AgentId,
	raw: Record<string, unknown>,
	request: Extract<HookRequest, { kind: "edit" }>,
	eventCwd: string,
	projectRoot: string,
): Promise<HookRequest> {
	const tool = asRecord(raw.tool_input);
	if (agent === "codex" && raw.tool_name === "apply_patch") {
		const patch = typeof tool.command === "string" ? tool.command : "";
		const headers = codexPatchHeaders(patch);
		for (const header of headers) {
			for (const path of new Set([header.from, header.to])) {
				const target = await resolveProjectPath(
					projectRoot,
					resolve(eventCwd, path),
				);
				if (
					target &&
					(await isProtectedPath(projectRoot, target.absolute, null))
				)
					return {
						...request,
						patchFiles: headers.map(({ from, to }) => ({
							from,
							to,
							content: null,
						})),
					};
			}
		}
		const files = await applyCodexPatch(
			projectRoot,
			patch,
			headers.map(({ kind, from, to }) => ({
				kind,
				from: resolve(eventCwd, from),
				to: resolve(eventCwd, to),
			})),
		);
		return files
			? { ...request, path: files[0]?.from ?? "", patchFiles: files }
			: {
					...request,
					path: headers[0]?.from ?? "",
					patchFiles: headers.map(({ from, to }) => ({
						from,
						to,
						content: null,
						unreadable: true,
					})),
				};
	}
	const edits =
		raw.tool_name === "MultiEdit" && Array.isArray(tool.edits)
			? tool.edits.map(asRecord)
			: [tool];
	if (raw.tool_name !== "Edit" && raw.tool_name !== "MultiEdit") return request;
	if (
		!edits.every(
			(edit) =>
				typeof edit.old_string === "string" &&
				typeof edit.new_string === "string",
		)
	)
		return request;
	const target = await resolveProjectPath(
		projectRoot,
		resolve(eventCwd, request.path),
	);
	if (!target) return request;
	let content: string;
	try {
		content = await readFile(target.absolute, "utf8");
	} catch {
		return request;
	}
	for (const edit of edits) {
		const old = edit.old_string as string;
		if (!content.includes(old)) return { ...request, skipContentCheck: true };
		content =
			edit.replace_all === true
				? content.replaceAll(old, edit.new_string as string)
				: content.replace(old, () => edit.new_string as string);
	}
	return { ...request, resultingContent: content };
}
function asRecord(value: unknown): Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {};
}
function stateDirectory(cwd: string): string {
	// Override the state root for isolated test runs; project hashes remain scoped below it.
	return join(
		process.env.FORGE614_DESIGN_STATE_DIR || tmpdir(),
		"forge614-design",
		createHash("sha256").update(resolve(cwd)).digest("hex"),
	);
}
function stateFile(cwd: string, sessionId: string): string {
	return join(
		stateDirectory(cwd),
		`${createHash("sha256").update(sessionId).digest("hex")}.json`,
	);
}
async function readSession(
	cwd: string,
	id: string,
): Promise<SessionState | null> {
	try {
		return JSON.parse(
			await readFile(stateFile(cwd, id), "utf8"),
		) as SessionState;
	} catch {
		return null;
	}
}
async function updateSession(
	cwd: string,
	id: string,
	update: (state: SessionState) => SessionState,
): Promise<boolean> {
	const key = stateFile(cwd, id);
	const previous = locks.get(key) ?? Promise.resolve();
	const operation = previous.then(async () => {
		const directory = stateDirectory(cwd);
		await mkdir(directory, { recursive: true, mode: 0o700 });
		await chmod(directory, 0o700);
		const lockDirectory = `${key}.lock`;
		let acquired = false;
		const deadline = Date.now() + 2000;
		while (Date.now() < deadline) {
			try {
				await mkdir(lockDirectory, { mode: 0o700 });
				acquired = true;
				break;
			} catch (error) {
				if (!isAlreadyExists(error)) throw error;
				try {
					const { mtimeMs } = await import("node:fs/promises").then(
						({ stat }) => stat(lockDirectory),
					);
					if (Date.now() - mtimeMs > 5000) {
						await rm(lockDirectory, { recursive: true, force: true });
						continue;
					}
				} catch (statError) {
					if (!isMissing(statError) && !isAlreadyExists(statError))
						throw statError;
				}
				await delay(5);
			}
		}
		if (!acquired) return false;
		try {
			const now = Date.now();
			for (const entry of await readdir(directory)) {
				const file = join(directory, entry);
				if (entry.endsWith(".lock")) {
					try {
						const { mtimeMs } = await import("node:fs/promises").then(
							({ stat }) => stat(file),
						);
						if (now - mtimeMs > 5000)
							await rm(file, { recursive: true, force: true });
					} catch {}
					continue;
				}
				if (entry.endsWith(".tmp")) {
					try {
						const { mtimeMs } = await import("node:fs/promises").then(
							({ stat }) => stat(file),
						);
						if (now - mtimeMs > 7 * 24 * 60 * 60 * 1000)
							await rm(file, { force: true });
					} catch {}
					continue;
				}
				if (!entry.endsWith(".json")) continue;
				try {
					const data = JSON.parse(await readFile(file, "utf8")) as SessionState;
					if (now - data.updatedAt > 7 * 24 * 60 * 60 * 1000)
						await rm(file, { force: true });
				} catch {
					/* Ignore malformed stale state. */
				}
			}
			const state = (await readSession(cwd, id)) ?? {
				files: [],
				consecutiveBlocks: 0,
				updatedAt: now,
			};
			const next = { ...update(state), updatedAt: now };
			const temporary = `${key}.${randomUUID()}.tmp`;
			await writeFile(temporary, `${JSON.stringify(next)}\n`, { mode: 0o600 });
			await rename(temporary, key);
			return true;
		} finally {
			if (acquired) await rmdir(lockDirectory).catch(() => {});
		}
	});
	locks.set(key, operation);
	try {
		return await operation;
	} finally {
		if (locks.get(key) === operation) locks.delete(key);
	}
}
async function eventWorkingDirectory(
	rawCwd: unknown,
	fallback: string,
	projectRoot: string,
): Promise<string> {
	const candidate = typeof rawCwd === "string" ? rawCwd : fallback;
	try {
		const target = await resolveProjectPath(projectRoot, candidate);
		return target?.absolute ?? fallback;
	} catch {
		return fallback;
	}
}
export async function findProjectRoot(cwd: string): Promise<string | null> {
	let current: string;
	try {
		current = await import("node:fs/promises").then(({ realpath }) =>
			realpath(resolve(cwd)),
		);
	} catch {
		return null;
	}
	for (;;) {
		try {
			await import("node:fs/promises").then(({ access }) =>
				access(join(current, "forge614-design.lock")),
			);
			return current;
		} catch {}
		const parent = resolve(current, "..");
		if (parent === current) return null;
		current = parent;
	}
}
function isAlreadyExists(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		error.code === "EEXIST"
	);
}
function isMissing(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		error.code === "ENOENT"
	);
}
function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
function looksLikePath(value: string): boolean {
	return (
		value.includes("/") ||
		/(?:\.lock|\.json|\.toml|\.md|\.tsx?|\.jsx?|\.css)$/i.test(value)
	);
}
