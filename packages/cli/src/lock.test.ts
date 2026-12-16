import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { fingerprint } from "./fingerprint";
import { type Lock, LockSchema, readLock, writeLock } from "./lock";

const directories: string[] = [];

async function temporaryDirectory(): Promise<string> {
	const directory = await mkdtemp(join(tmpdir(), "forge614-cli-"));
	directories.push(directory);
	return directory;
}

afterEach(async () => {
	await Promise.all(
		directories
			.splice(0)
			.map((directory) => rm(directory, { recursive: true, force: true })),
	);
});

describe("fingerprint", () => {
	it("fingerprint ignores CRLF vs LF", () => {
		expect(fingerprint("first\r\nsecond\r\n")).toBe(
			fingerprint("first\nsecond\n"),
		);
	});

	it("fingerprint treats UTF-8 bytes like the equivalent string", () => {
		const content = "first\nsecond\n";

		expect(fingerprint(new TextEncoder().encode(content))).toBe(
			fingerprint(content),
		);
	});

	it("fingerprint normalizes CRLF in UTF-8 bytes", () => {
		const content = "first\r\nsecond\r\n";

		expect(fingerprint(new TextEncoder().encode(content))).toBe(
			fingerprint("first\nsecond\n"),
		);
	});

	it("fingerprint changes when quotes change", () => {
		expect(fingerprint('const label = "Save";')).not.toBe(
			fingerprint("const label = 'Save';"),
		);
	});
});

describe("readLock and writeLock", () => {
	it.each(["../victim.txt", "/tmp/victim.txt", "", "src\\victim.txt"])(
		"rejects unsafe file key %s",
		(path) => {
			expect(
				LockSchema.safeParse({
					theme: "lienzo",
					themeVersion: "1.0.0",
					registryVersion: "1.2.3",
					registryUrl: "https://example.com/r",
					agents: [],
					hookCommand: "forge614-design",
					files: { [path]: "a".repeat(64) },
				}).success,
			).toBe(false);
		},
	);

	it("rejects unsafe paths in every initChanges stylesheet map", () => {
		expect(
			LockSchema.safeParse({
				theme: "lienzo",
				themeVersion: "1.0.0",
				registryVersion: "1.2.3",
				registryUrl: "https://example.com/r",
				agents: [],
				hookCommand: "forge614-design",
				files: {},
				initChanges: {
					agentsMdCreated: false,
					agentsMdSeparatorAdded: false,
					claudeImportAdded: false,
					claudeImportSeparatorAdded: false,
					packages: [],
					stylesheetImports: {
						"../x.css": { importPath: "./x", separatorAdded: false },
					},
				},
			}).success,
		).toBe(false);
	});

	it("writeLock then readLock round-trips", async () => {
		const cwd = await temporaryDirectory();
		const lock: Lock = {
			theme: "lienzo",
			themeVersion: "1.0.0",
			registryVersion: "1.2.3",
			registryUrl: "https://example.com/r",
			agents: ["codex", "claude-code"],
			hookCommand: "forge614-design hook",
			files: { "src/button.tsx": fingerprint("export const Button = 1;\n") },
		};

		await writeLock(cwd, lock);

		expect(await readLock(cwd)).toEqual(lock);
	});

	it("readLock returns null when the lock file does not exist", async () => {
		expect(await readLock(await temporaryDirectory())).toBeNull();
	});

	it("readLock explains invalid JSON", async () => {
		const cwd = await temporaryDirectory();
		await writeFile(join(cwd, "forge614-design.lock"), "{invalid", "utf8");

		await expect(readLock(cwd)).rejects.toThrow(/invalid JSON/i);
	});

	it("readLock explains JSON that does not match the lock schema", async () => {
		const cwd = await temporaryDirectory();
		await writeFile(
			join(cwd, "forge614-design.lock"),
			JSON.stringify({ theme: "lienzo" }),
			"utf8",
		);

		await expect(readLock(cwd)).rejects.toThrow(
			/invalid forge614-design\.lock/i,
		);
	});

	it("writeLock sorts keys recursively and uses stable JSON formatting", async () => {
		const cwd = await temporaryDirectory();
		const lock: Lock = {
			theme: "lienzo",
			themeVersion: "1.0.0",
			registryVersion: "1.2.3",
			registryUrl: "https://example.com/r",
			agents: ["codex"],
			hookCommand: "forge614-design hook",
			files: {
				"z.tsx": "b".repeat(64),
				"a.tsx": "a".repeat(64),
				"A.tsx": "c".repeat(64),
			},
		};

		await writeLock(cwd, lock);
		const firstWrite = await readFile(
			join(cwd, "forge614-design.lock"),
			"utf8",
		);
		await writeLock(cwd, lock);

		expect(await readFile(join(cwd, "forge614-design.lock"), "utf8")).toBe(
			firstWrite,
		);
		expect(firstWrite.indexOf('"A.tsx"')).toBeLessThan(
			firstWrite.indexOf('"a.tsx"'),
		);
		expect(firstWrite.indexOf('"a.tsx"')).toBeLessThan(
			firstWrite.indexOf('"z.tsx"'),
		);
		expect(firstWrite.indexOf('\n\t"agents":')).toBeLessThan(
			firstWrite.indexOf('\n\t"files":'),
		);
		expect(firstWrite.indexOf('\n\t"files":')).toBeLessThan(
			firstWrite.indexOf('\n\t"hookCommand":'),
		);
		expect(firstWrite).toContain('\n\t"files": {\n\t\t"A.tsx":');
		expect(firstWrite.endsWith("\n")).toBe(true);
	});
});
