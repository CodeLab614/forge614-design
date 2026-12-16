import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { fingerprint } from "../fingerprint";
import { type Lock, writeLock } from "../lock";
import { loadTheme } from "../theme/load";
import type { CheckContext, RuleId } from "./index";
import { checkProject, checkSource, loadCheckContext } from "./index";
import { createThemeDesignSystem } from "./tailwind-design-system";

const existsSyncMock = vi.hoisted(() => vi.fn());
vi.mock("node:fs", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs")>();
	return { ...actual, existsSync: existsSyncMock };
});

const repoRoot = resolve(import.meta.dirname, "../../../..");
const themeRoot = join(repoRoot, "packages/themes/lienzo");
const altThemeRoot = join(repoRoot, "packages/cli/fixtures/themes/lienzo-alt");
const tempProjects: string[] = [];

async function makeContext(themeDir = themeRoot): Promise<CheckContext> {
	const manifest = await loadTheme(themeDir);
	const cwd = await mkdtemp(join(tmpdir(), "forge614-check-"));
	tempProjects.push(cwd);
	return {
		cwd,
		manifest,
		lock: makeLock(manifest.name),
		tsconfigPaths: { "@/*": ["./*"] },
		exceptions: [],
		projectFiles: new Set(),
		projectClasses: new Set(),
		tailwindDesignSystem: await createThemeDesignSystem(
			join(themeDir, "tokens.css"),
		),
	};
}

function makeLock(theme: string, files: Record<string, string> = {}): Lock {
	return {
		theme,
		themeVersion: "1.0.0",
		registryVersion: "1.0.0",
		registryUrl: "https://registry.example.com",
		agents: [],
		hookCommand: "forge614-design hook",
		files,
	};
}

function rules(source: string, context: CheckContext): RuleId[] {
	return checkSource("src/app.tsx", source, context).map(({ rule }) => rule);
}

function classLocations(
	source: string,
	needle: string,
): { line: number; column: number }[] {
	return [...source.matchAll(new RegExp(needle, "g"))].map((match) => {
		const offset = match.index ?? 0;
		const before = source.slice(0, offset);
		return {
			line: before.split("\n").length,
			column: before.length - before.lastIndexOf("\n"),
		};
	});
}

describe("checkSource rules", () => {
	it("arbitrary-values", async () => {
		const context = await makeContext();
		const source = '<div className="p-[13px]" />';
		const violation = checkSource("src/app.tsx", source, context).find(
			({ rule }) => rule === "arbitrary-values",
		);
		expect(violation?.line).toBe(1);
		expect(violation?.column).toBe(source.indexOf("p-[13px]") + 1);
		const variableColor = checkSource(
			"src/app.tsx",
			'<div className="bg-(--color-fg)" />',
			context,
		).find(({ rule }) => rule === "arbitrary-values");
		expect(variableColor?.suggestion).toBe("Use bg-fg.");
		expect(rules('<div className="p-content" />', context)).not.toContain(
			"arbitrary-values",
		);
	});

	it("arbitrary opacity is reported by both arbitrary-values and unknown-token", async () => {
		const context = await makeContext();
		const source = '<div className="bg-red-500/[0.5]" />';
		const findings = checkSource("src/app.tsx", source, context);
		for (const rule of ["arbitrary-values", "unknown-token"] as const) {
			expect(findings.find((finding) => finding.rule === rule)).toMatchObject({
				rule,
				line: 1,
				column: source.indexOf("bg-red-500/[0.5]") + 1,
			});
		}
	});

	it("literal-colors", async () => {
		const context = await makeContext();
		const colorSource = '<div style={{ color: "#ff0000" }} />';
		const colorFinding = checkSource("src/app.tsx", colorSource, context).find(
			({ rule }) => rule === "literal-colors",
		);
		expect(colorFinding).toMatchObject({
			rule: "literal-colors",
			line: 1,
			column: colorSource.indexOf("#ff0000") + 1,
		});
		expect(rules('<div style={{ color: "red" }} />', context)).toContain(
			"literal-colors",
		);
		expect(
			rules('<div style={{ fontFamily: "Red Hat Display" }} />', context),
		).not.toContain("literal-colors");
		expect(
			rules('<div style={{ color: "var(--color-fg)" }} />', context),
		).not.toContain("literal-colors");
		expect(
			checkSource("src/app.css", ".x { color: rgb(255 0 0); }", context).map(
				({ rule }) => rule,
			),
		).toContain("literal-colors");
		const functionColors = checkSource(
			"src/app.css",
			".x { filter: drop-shadow(0 0 red); --fallback: var(--x, #f00); }",
			context,
		).filter(({ rule }) => rule === "literal-colors");
		expect(functionColors).toHaveLength(2);
	});

	it("forbidden-utilities", async () => {
		const context = await makeContext();
		const source = '<div className="hover:border-x" />';
		const finding = checkSource("src/app.tsx", source, context).find(
			({ rule }) => rule === "forbidden-utilities",
		);
		expect(finding).toMatchObject({
			rule: "forbidden-utilities",
			line: 1,
			column: source.indexOf("hover:border-x") + 1,
		});
		expect(
			rules('<div className="focus-visible:outline-indigo" />', context),
		).not.toContain("forbidden-utilities");
	});

	it.each(["border-2", "border-red-500", "shadow-md", "ring-2", "divide-y"])(
		"forbidden %s has one finding with useful theme separation tokens",
		async (utility) => {
			const context = await makeContext();
			const findings = checkSource(
				"src/app.tsx",
				`<div className="${utility}" />`,
				context,
			);
			expect(findings.map(({ rule }) => rule)).toEqual(["forbidden-utilities"]);
			expect(findings[0]?.suggestion).toContain("bg-soft");
			expect(findings[0]?.suggestion).toContain("bg-raised");
			expect(findings[0]?.suggestion).toContain("gap-content");
			expect(findings[0]?.suggestion).toContain("p-section");
			expect(findings[0]?.suggestion).not.toMatch(/border-(?:body|dim)/);
		},
	);

	it("uses generic surface guidance when the guide is unrelated and tokens are absent", async () => {
		const context = await makeContext();
		context.manifest.guide = "The body font is Geist.";
		context.manifest.tokens.color = {};
		context.manifest.tokens.spacing = {};
		const finding = checkSource(
			"src/app.tsx",
			'<div className="border-2" />',
			context,
		).find(({ rule }) => rule === "forbidden-utilities");
		expect(finding?.suggestion).toBe(
			"Separate surfaces with background contrast and spacing. Use the theme's surface and spacing tokens.",
		);
	});

	it("unknown-token", async () => {
		const context = await makeContext();
		const source = '<div className="bg-not-a-token" />';
		const finding = checkSource("src/app.tsx", source, context).find(
			({ rule }) => rule === "unknown-token",
		);
		expect(finding).toMatchObject({
			rule: "unknown-token",
			line: 1,
			column: source.indexOf("bg-not-a-token") + 1,
		});
		const rounded = checkSource(
			"src/app.tsx",
			'<div className="rounded-lg" />',
			context,
		).find(({ rule }) => rule === "unknown-token");
		expect(rounded?.suggestion).toContain("rounded-card / rounded-control");
		expect(rules('<div className="bg-white" />', context)).toContain(
			"unknown-token",
		);
		expect(rules('<div className="bg-ink" />', context)).not.toContain(
			"unknown-token",
		);
	});

	it("p-card is unknown-token even though card is a radius token", async () => {
		const context = await makeContext();
		expect(rules('<div className="p-card" />', context)).toContain(
			"unknown-token",
		);
		expect(rules('<div className="gap-card" />', context)).toContain(
			"unknown-token",
		);
	});

	it("my-card is unknown-token when the project CSS does not define it", async () => {
		const context = await makeContext();
		expect(rules('<div className="my-card" />', context)).toContain(
			"unknown-token",
		);
	});

	it("inline-style", async () => {
		const context = await makeContext();
		const source = '<div style={{ marginTop: "12px" }} />';
		const finding = checkSource("src/app.tsx", source, context).find(
			({ rule }) => rule === "inline-style",
		);
		expect(finding).toMatchObject({
			rule: "inline-style",
			line: 1,
			column: source.indexOf('"12px"') + 1,
		});
		expect(
			rules('<div style={{ color: "var(--color-fg)" }} />', context),
		).not.toContain("inline-style");
	});

	it("native-elements", async () => {
		const context = await makeContext();
		const violation = checkSource(
			"src/app.tsx",
			"<button>Save</button>",
			context,
		).find(({ rule }) => rule === "native-elements");
		expect(violation).toMatchObject({
			rule: "native-elements",
			line: 1,
			column: 2,
		});
		expect(violation?.suggestion).toContain("Button");
		expect(violation?.suggestion).toContain("@/components/button");
		expect(rules("<main>Save</main>", context)).not.toContain(
			"native-elements",
		);
	});

	it("foreign-ui", async () => {
		const context = await makeContext();
		const source = 'import { Button } from "@mui/material";';
		const finding = checkSource("src/app.tsx", source, context).find(
			({ rule }) => rule === "foreign-ui",
		);
		expect(finding).toMatchObject({
			rule: "foreign-ui",
			line: 1,
			column: source.indexOf('"@mui') + 1,
		});
		expect(
			rules('import { Button } from "@/components/button";', context),
		).not.toContain("foreign-ui");
		await mkdir(join(context.cwd, "components/ui"), { recursive: true });
		const component = "export const Button = () => null;";
		await writeFile(join(context.cwd, "components/ui/button.tsx"), component);
		expect(
			checkSource(
				"src/app.tsx",
				'import { Button } from "@/components/ui/button";',
				context,
			).map(({ rule }) => rule),
		).toContain("foreign-ui");
		context.lock.files["components/ui/button.tsx"] = fingerprint(component);
		expect(
			checkSource(
				"src/app.tsx",
				'import { Button } from "@/components/ui/button";',
				context,
			).map(({ rule }) => rule),
		).not.toContain("foreign-ui");
	});

	it("foreign-theme", async () => {
		const context = await makeContext();
		const component = "export const Button = () => null;";
		await mkdir(join(context.cwd, "components/other-theme"), {
			recursive: true,
		});
		await mkdir(join(context.cwd, "components"), { recursive: true });
		await writeFile(join(context.cwd, "components/button.tsx"), component);
		await writeFile(
			join(context.cwd, "components/other-theme/button.tsx"),
			component,
		);
		context.lock.files["components/button.tsx"] = fingerprint(component);
		const lockImport = 'import { Button } from "@/components/button";';
		const foreignImport =
			'import { Button } from "@/components/other-theme/button";';
		expect(
			checkSource("src/app.tsx", lockImport, context).map(({ rule }) => rule),
		).not.toContain("foreign-theme");
		const foreignFinding = checkSource(
			"src/app.tsx",
			foreignImport,
			context,
		).find(({ rule }) => rule === "foreign-theme");
		expect(foreignFinding).toMatchObject({
			rule: "foreign-theme",
			line: 1,
			column: foreignImport.indexOf('"@/') + 1,
		});
	});
});

describe("source extraction and project checks", () => {
	it("class extraction descends into arrays, object keys, and cva definitions", async () => {
		const context = await makeContext();
		const source = [
			'const styles = cva("bg-fg", { variants: { tone: { danger: "bg-red-500" } }, compoundVariants: [{ class: "p-[13px]" }], className: "text-fg" });',
			'cn(["bg-red-500"]); cn({ "bg-red-500": active }); clsx("bg-fg", { "bg-red-500": active });',
		].join("\n");
		const findings = checkSource("src/app.tsx", source, context);
		const unknown = findings.filter(({ rule }) => rule === "unknown-token");
		expect(unknown).toHaveLength(4);
		expect(unknown.map(({ line, column }) => ({ line, column }))).toEqual(
			classLocations(source, "bg-red-500"),
		);
		expect(findings.some(({ rule }) => rule === "arbitrary-values")).toBe(true);
	});

	it("class extraction supports the class helper family and suffix className attributes", async () => {
		const context = await makeContext();
		const source = [
			'<div containerClassName="bg-red-500" />',
			'<div classNames={{ root: "bg-red-500", label: "bg-fg" }} />',
			'cx("bg-red-500"); twMerge("bg-red-500"); tv({ base: "bg-red-500" }); classNames("bg-red-500");',
		].join("\n");
		expect(
			checkSource("src/app.tsx", source, context).filter(
				({ rule }) => rule === "unknown-token",
			),
		).toHaveLength(6);
	});

	it("class constants in the same file are analyzed", async () => {
		const context = await makeContext();
		const source = 'const base = "bg-red-500";\n<div className={base} />';
		const finding = checkSource("src/app.tsx", source, context).find(
			({ rule }) => rule === "unknown-token",
		);
		expect(finding).toMatchObject({ line: 1, column: 15 });
	});

	it.each([
		["bg-cover", false],
		["bg-none", false],
		["bg-center", false],
		["bg-no-repeat", false],
		["bg-linear-to-r", false],
		["text-ellipsis", false],
		["text-wrap", false],
		["text-balance", false],
		["stroke-2", false],
		["fill-none", false],
		["from-10%", false],
		["via-50%", false],
		["decoration-2", false],
		["max-w-none", false],
		["w-1/5", false],
		["rounded-lg", true],
		["text-sm", true],
		["shadow-sm", false],
		["bg-red-500", true],
		["p-4", true],
		["p-0", true],
		["left-0", true],
		["font-sans", true],
		["outlined", false],
		["bg-fg", false],
		["rounded-card", false],
		["bg-transparent", false],
		["w-full", false],
		["bg-fg/50", false],
		["sr-only", false],
		["flex", false],
		["max-w-none", false],
		["bg-(--color-fg)", false],
		["p-[13px]", false],
		["font-bold", false],
		["group", false],
		["peer", false],
		["my-card", true],
	])(
		"Tailwind recognizes theme-specific class %s as expected",
		async (className, unknown) => {
			const context = await makeContext();
			const finding = checkSource(
				"src/app.tsx",
				`<div className="${className}" />`,
				context,
			).find(({ rule }) => rule === "unknown-token");
			expect(Boolean(finding)).toBe(unknown);
			if (unknown)
				expect(finding).toMatchObject({
					line: 1,
					column: `<div className="${className}" />`.indexOf(className) + 1,
				});
		},
	);

	it.each([
		"md:hover:bg-red-500",
		"group-hover:rounded-lg",
		"data-[x]:bg-red-500",
		"!p-4",
		"bg-red-500/50",
	])(
		"unknown theme utilities remain violations through variants: %s",
		async (className) => {
			const context = await makeContext();
			const source = `<div className="${className}" />`;
			const finding = checkSource("src/app.tsx", source, context).find(
				({ rule }) => rule === "unknown-token",
			);
			expect(finding).toMatchObject({
				line: 1,
				column: source.indexOf(className) + 1,
			});
		},
	);

	it.each(["md:hover:bg-fg", "group-hover:rounded-card", "data-[x]:text-fg"])(
		"valid theme utilities remain valid through variants: %s",
		async (className) => {
			const context = await makeContext();
			expect(
				checkSource(
					"src/app.tsx",
					`<div className="${className}" />`,
					context,
				).filter(({ rule }) => rule === "unknown-token"),
			).toEqual([]);
		},
	);

	it.each([
		['<div className=" p-[13px]" />', "p-[13px]", 18],
		["<div className={`p-[13px] ${" + "x" + "}`} />", "p-[13px]", 18],
		["<div className={`${" + "x} p-[13px]" + "`} />", "p-[13px]", 23],
	])("reports exact class columns for %s", async (source, needle, column) => {
		const context = await makeContext();
		const finding = checkSource("src/app.tsx", source, context).find(
			({ rule }) => rule === "arbitrary-values",
		);
		expect(finding).toMatchObject({ line: 1, column });
		expect(source.slice(column - 1, column - 1 + needle.length)).toBe(needle);
	});

	it("checkSource resolves import paths without filesystem access", async () => {
		const context = await makeContext();
		existsSyncMock.mockClear();
		existsSyncMock.mockImplementation(() => {
			throw new Error("checkSource must not touch node:fs");
		});
		expect(() =>
			checkSource(
				"src/app.tsx",
				'import X from "@/components/new-button";',
				context,
			),
		).not.toThrow();
		expect(existsSyncMock).not.toHaveBeenCalled();
	});

	it("flags imports into theme component folders even before the file exists", async () => {
		const context = await makeContext();
		context.projectFiles.add("components/new-button.tsx");
		const finding = checkSource(
			"src/app.tsx",
			'import NewButton from "@/components/new-button";',
			context,
		).find(({ rule }) => rule === "foreign-theme");
		expect(finding?.rule).toBe("foreign-theme");
	});

	it("covers literal colors in JSX color attributes and CSS variable style values", async () => {
		const context = await makeContext();
		const source =
			'<svg fill="red" stroke="currentColor" color="inherit" stopColor="var(--x, #f00)" />\n<div style={{ "--c": "red", filter: "drop-shadow(0 0 red)" }} />';
		const [firstLine = "", secondLine = ""] = source.split("\n");
		const findings = checkSource("src/app.tsx", source, context).filter(
			({ rule }) => rule === "literal-colors",
		);
		expect(findings).toHaveLength(4);
		expect(findings.map(({ line }) => line)).toEqual([1, 1, 2, 2]);
		expect(findings.map(({ column }) => column)).toEqual([
			firstLine.indexOf('red"') + 1,
			firstLine.indexOf("#f00") + 1,
			secondLine.indexOf('red"') + 1,
			secondLine.lastIndexOf("red)") + 1,
		]);
	});

	it("allows inline custom properties when configured and still checks their colors", async () => {
		const context = await makeContext();
		context.manifest.rules.allowInlineStyleVars = true;
		const allowed = checkSource(
			"src/app.tsx",
			'<div style={{ "--i": i }} />',
			context,
		);
		expect(allowed.some(({ rule }) => rule === "inline-style")).toBe(false);
		const color = checkSource(
			"src/app.tsx",
			'<div style={{ "--i": "red" }} />',
			context,
		);
		expect(color.some(({ rule }) => rule === "literal-colors")).toBe(true);
	});

	it("rejects styles with spreads or non-literal objects clearly", async () => {
		const context = await makeContext();
		const findings = checkSource(
			"src/app.tsx",
			"<div style={{ ...styles }} /><div style={styles} />",
			context,
		).filter(({ rule }) => rule === "inline-style");
		expect(findings).toHaveLength(2);
		expect(
			findings.every(({ message }) => /cannot be checked/i.test(message)),
		).toBe(true);
	});

	it("flags native elements created through React.createElement and createElement", async () => {
		const context = await makeContext();
		const findings = checkSource(
			"src/app.tsx",
			'React.createElement("button"); createElement("button");',
			context,
		).filter(({ rule }) => rule === "native-elements");
		expect(findings).toHaveLength(2);
	});

	it("checks dynamic imports and require calls for foreign UI libraries", async () => {
		const context = await makeContext();
		const source =
			'import("@base-ui-components/react"); import("@headlessui/react"); require("react-aria-components");';
		expect(
			checkSource("src/app.tsx", source, context).filter(
				({ rule }) => rule === "foreign-ui",
			),
		).toHaveLength(3);
	});

	it("forbidden utility matching uses Tailwind roots and permits removal utilities", async () => {
		const context = await makeContext();
		const source =
			'<div className="outlined bordered shadowy border-0 border-x-0 outline-none outline-hidden shadow-none ring-0 divide-none" />';
		expect(
			checkSource("src/app.tsx", source, context).filter(
				({ rule }) => rule === "forbidden-utilities",
			),
		).toEqual([]);
	});

	it("cn with conditional valid class yields no violation", async () => {
		const context = await makeContext();
		expect(rules('cn("bg-ink", active && "text-fg")', context)).toEqual([]);
	});

	it("template literal fixed parts are checked", async () => {
		const context = await makeContext();
		const source =
			"<div className={`bg-ink $" + '{active ? "p-content" : "p-[13px]"}`} />';
		expect(rules(source, context)).toContain("arbitrary-values");
	});

	it("alias and relative imports of a lock file are theme imports", async () => {
		const context = await makeContext();
		const component = "export const Button = () => null;";
		await mkdir(join(context.cwd, "components"), { recursive: true });
		await writeFile(join(context.cwd, "components/button.tsx"), component);
		context.lock.files["components/button.tsx"] = fingerprint(component);
		expect(
			checkSource(
				"src/app.tsx",
				'import { Button } from "@/components/button";',
				context,
			).map(({ rule }) => rule),
		).not.toContain("foreign-theme");
		expect(
			checkSource(
				"src/pages/home.tsx",
				'import { Button } from "../../components/button";',
				context,
			).map(({ rule }) => rule),
		).not.toContain("foreign-theme");
	});

	it("same-folder file not in lock is analyzed as app code", async () => {
		const context = await makeContext();
		const source = await readFile(
			join(themeRoot, "components/button.tsx"),
			"utf8",
		);
		expect(
			checkSource("components/custom.tsx", source, context).map(
				({ rule }) => rule,
			),
		).not.toContain("unknown-token");
	});

	it("lienzo reference/login.tsx has zero violations", async () => {
		const context = await installFixtureTheme(themeRoot);
		const source = await readFile(
			join(themeRoot, "reference/login.tsx"),
			"utf8",
		);
		expect(checkSource("reference/login.tsx", source, context)).toEqual([]);
	});

	it("CSS @apply checks utility classes", async () => {
		const context = await makeContext();
		expect(
			checkSource("src/app.css", ".bad { @apply p-[13px]; }", context).map(
				({ rule }) => rule,
			),
		).toContain("arbitrary-values");
	});

	it("lienzo-alt reference/login.tsx has zero violations", async () => {
		const context = await installFixtureTheme(altThemeRoot);
		const source = await readFile(
			join(altThemeRoot, "reference/login.tsx"),
			"utf8",
		);
		expect(checkSource("reference/login.tsx", source, context)).toEqual([]);
	});

	it("theme components have no class-rule false positives except their foreign imports", async () => {
		for (const themeDir of [themeRoot, altThemeRoot]) {
			const theme = await loadTheme(themeDir);
			const context = await makeContext(themeDir);
			for (const file of theme.components.flatMap(({ files }) => files)) {
				if (!file.endsWith(".tsx")) continue;
				const source = await readFile(join(themeDir, file), "utf8");
				expect(
					checkSource(file, source, context).filter(({ rule }) =>
						[
							"unknown-token",
							"forbidden-utilities",
							"arbitrary-values",
						].includes(rule),
					),
				).toEqual([]);
			}
		}
	});

	it("forbidden utility allowed under focus-visible only", async () => {
		const context = await makeContext();
		expect(
			rules(
				'<div className="outline-indigo focus-visible:outline-indigo" />',
				context,
			).filter((rule) => rule === "forbidden-utilities"),
		).toHaveLength(1);
	});

	it("lock file with edited content is reported as customized, not as a violation", async () => {
		const context = await makeContext();
		const relativeFile = "src/components/button.tsx";
		await mkdir(dirname(join(context.cwd, relativeFile)), { recursive: true });
		await writeFile(join(context.cwd, relativeFile), "<button />");
		context.lock.files[relativeFile] = fingerprint("<Button />");
		const result = await checkProject(context);
		expect(result.customized).toContain(relativeFile);
		expect(result.violations).toEqual([]);
	});

	it("exception in config silences only its rule and path", async () => {
		const context = await makeContext();
		context.exceptions = [
			{
				rule: "arbitrary-values",
				path: "src/legacy/*.tsx",
				reason: "Legacy migration",
			},
		];
		expect(
			checkSource(
				"src/legacy/old.tsx",
				'<div className="p-[13px]" />',
				context,
			),
		).toEqual([]);
		expect(
			checkSource("src/new.tsx", '<div className="p-[13px]" />', context),
		).toHaveLength(1);
	});

	it("loadCheckContext loads installed theme, lock, exceptions and extended tsconfig paths", async () => {
		const context = await makeContext();
		await writeLock(context.cwd, makeLock("lienzo"));
		await mkdir(join(context.cwd, ".agents/forge614-design"), {
			recursive: true,
		});
		await writeFile(
			join(context.cwd, ".agents/forge614-design/theme.json"),
			await readFile(join(themeRoot, "theme.json"), "utf8"),
		);
		const tokensContent = await readFile(join(themeRoot, "tokens.css"));
		await mkdir(join(context.cwd, "styles"), { recursive: true });
		await writeFile(join(context.cwd, "styles/tokens.css"), tokensContent);
		await writeLock(
			context.cwd,
			makeLock("lienzo", { "styles/tokens.css": fingerprint(tokensContent) }),
		);
		await writeFile(
			join(context.cwd, "base.json"),
			JSON.stringify({
				compilerOptions: { baseUrl: ".", paths: { "@/*": ["src/*"] } },
			}),
		);
		await writeFile(
			join(context.cwd, "tsconfig.json"),
			JSON.stringify({ extends: "./base.json" }),
		);
		await writeFile(
			join(context.cwd, "forge614-design.config.json"),
			JSON.stringify({ exceptions: [] }),
		);
		const loaded = await loadCheckContext(context.cwd);
		expect(loaded.tsconfigPaths["@/*"]).toEqual(["src/*"]);
		expect(loaded.manifest.name).toBe("lienzo");
		const loadStartedAt = performance.now();
		await loadCheckContext(context.cwd);
		expect(performance.now() - loadStartedAt).toBeLessThan(500);
		await writeFile(
			join(context.cwd, "forge614-design.config.json"),
			JSON.stringify({
				exceptions: [
					{ rule: "arbitrary-values", path: "src/legacy/*.tsx", reason: "  " },
				],
			}),
		);
		await expect(loadCheckContext(context.cwd)).rejects.toThrow(
			/Invalid forge614-design.config.json/,
		);
	});

	it("loadCheckContext explains when the theme is not installed", async () => {
		const cwd = await mkdtemp(join(tmpdir(), "forge614-uninstalled-"));
		tempProjects.push(cwd);
		await expect(loadCheckContext(cwd)).rejects.toThrow(
			/theme is not installed/i,
		);
	});

	it("loadCheckContext uses no aliases when the project has no tsconfig", async () => {
		const context = await installFixtureTheme(themeRoot);
		const loaded = await loadCheckContext(context.cwd);
		expect(loaded.tsconfigPaths).toEqual({});
	});

	it("my-card passes when the project CSS defines .my-card", async () => {
		const context = await installFixtureTheme(themeRoot);
		await writeFile(join(context.cwd, "app.css"), ".my-card { color: red; }");
		const loaded = await loadCheckContext(context.cwd);
		expect(rules('<div className="my-card" />', loaded)).not.toContain(
			"unknown-token",
		);
	});

	it("project classes pass through variants and important modifiers", async () => {
		const context = await installFixtureTheme(themeRoot);
		await writeFile(join(context.cwd, "app.css"), ".bg-brandy { color: red; }");
		const loaded = await loadCheckContext(context.cwd);
		for (const className of ["hover:bg-brandy", "md:!bg-brandy"]) {
			const source = `<div className="${className}" />`;
			const findings = checkSource("src/app.tsx", source, loaded);
			expect(findings.filter(({ rule }) => rule === "unknown-token")).toEqual(
				[],
			);
		}
	});

	it("variant project classes remain unknown without a project CSS definition", async () => {
		const context = await makeContext();
		const source = '<div className="hover:bg-brandy" />';
		const finding = checkSource("src/app.tsx", source, context).find(
			({ rule }) => rule === "unknown-token",
		);
		expect(finding).toMatchObject({
			rule: "unknown-token",
			line: 1,
			column: source.indexOf("hover:bg-brandy") + 1,
		});
	});

	it("a project @utility is accepted", async () => {
		const context = await installFixtureTheme(themeRoot);
		await writeFile(
			join(context.cwd, "app.css"),
			"@utility tab-* { tab-size: --value(--tab-size-*); }",
		);
		const loaded = await loadCheckContext(context.cwd);
		expect(loaded.tailwindDesignSystem.utilities.has("tab", "functional")).toBe(
			true,
		);
		expect(rules('<div className="tab-active" />', loaded)).not.toContain(
			"unknown-token",
		);
	});

	it("checkSource uses CSS classes declared in the CSS source itself", async () => {
		const context = await makeContext();
		expect(
			checkSource(
				"src/app.css",
				".my-card { color: red; }\n.other { @apply my-card; }",
				context,
			).filter(({ rule }) => rule === "unknown-token"),
		).toEqual([]);
	});

	it("checkSource over a 600-line TSX fixture < 1000 ms", async () => {
		const context = await makeContext();
		const source = await readFile(
			join(import.meta.dirname, "__fixtures__/large.tsx"),
			"utf8",
		);
		expect(source.split("\n").length).toBeGreaterThan(600);
		const start = performance.now();
		checkSource("src/large.tsx", source, context);
		expect(performance.now() - start).toBeLessThan(1000);
	});
});

async function installFixtureTheme(themeDir: string): Promise<CheckContext> {
	const context = await makeContext(themeDir);
	const manifest = await readFile(join(themeDir, "theme.json"), "utf8");
	await mkdir(join(context.cwd, ".agents/forge614-design"), {
		recursive: true,
	});
	await writeFile(
		join(context.cwd, ".agents/forge614-design/theme.json"),
		manifest,
	);
	const files: Record<string, string> = {};
	for (const component of context.manifest.components) {
		for (const file of component.files) {
			const content = await readFile(join(themeDir, file));
			const destination = join(context.cwd, file);
			await mkdir(dirname(destination), { recursive: true });
			await writeFile(destination, content);
			files[relative(context.cwd, destination)] = fingerprint(content);
		}
	}
	const tokenContent = await readFile(join(themeDir, "tokens.css"));
	const tokensDestination = join(context.cwd, "styles/tokens.css");
	await mkdir(dirname(tokensDestination), { recursive: true });
	await writeFile(tokensDestination, tokenContent);
	files["styles/tokens.css"] = fingerprint(tokenContent);
	context.lock = makeLock(context.manifest.name, files);
	await writeLock(context.cwd, context.lock);
	return context;
}

afterAll(async () => {
	for (const project of tempProjects.splice(0))
		await rm(project, { recursive: true, force: true });
});
