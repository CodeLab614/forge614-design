import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	cpSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { materializeRegistry } from "../../../../apps/web/src/lib/registry/storage";
import {
	buildRegistry,
	writeStaging,
} from "../../../../scripts/registry/items";

export async function makeTestRegistry(): Promise<{
	root: string;
	base: string;
	cleanup: () => void;
}> {
	const repositoryRoot = resolve(import.meta.dirname, "../../../..");
	const base = mkdtempSync(join(tmpdir(), "forge614-task6-registry-"));
	const store = join(base, "registry");
	const materialized = join(base, "public/r");
	const icons = join(base, "packages/icons/src");
	const themes = join(base, "packages/themes");
	mkdirSync(icons, { recursive: true });
	mkdirSync(themes, { recursive: true });
	for (const path of [
		"contract.ts",
		"geometry.ts",
		"factory-core.ts",
		"resolve.ts",
		"resolve/types.ts",
		"web/factory.tsx",
		"native/factory.tsx",
	])
		cpSync(
			join(repositoryRoot, "packages/icons/src", path),
			join(icons, path),
			{
				recursive: true,
			},
		);
	for (const theme of ["lienzo", "lienzo-alt"])
		cpSync(
			join(
				repositoryRoot,
				theme === "lienzo"
					? "packages/themes/lienzo"
					: "packages/cli/fixtures/themes/lienzo-alt",
			),
			join(themes, theme),
			{ recursive: true },
		);
	const built = await buildRegistry({
		catalog: [],
		iconsSrcDir: icons,
		themesDir: themes,
	});
	const staging = join(base, "staging");
	const output = join(base, "built");
	const registryJson = await writeStaging(staging, built);
	const result = spawnSync(
		"bunx",
		["shadcn", "build", registryJson, "--output", output, "--cwd", staging],
		{
			cwd: repositoryRoot,
			encoding: "utf8",
			timeout: 120_000,
		},
	);
	if (result.status !== 0)
		throw new Error(`shadcn build failed: ${result.stderr}`);
	const files: Record<string, string> = {};
	for (const entry of readdirSync(output, {
		recursive: true,
		withFileTypes: true,
	})) {
		if (!entry.isFile()) continue;
		const path = join(entry.parentPath, entry.name);
		const relativePath = path.slice(output.length + 1).replaceAll("\\", "/");
		const bytes = readFileSync(path);
		const hash = createHash("sha256").update(bytes).digest("hex");
		files[relativePath] = hash;
		mkdirSync(join(store, "store"), { recursive: true });
		writeFileSync(join(store, "store", `${hash}.json`), bytes);
	}
	mkdirSync(join(store, "versions"), { recursive: true });
	writeFileSync(
		join(store, "versions/0.1.0.json"),
		JSON.stringify({ version: "0.1.0", files }),
	);
	await materializeRegistry(store, materialized);
	const latest = join(materialized, "0.2.0");
	cpSync(join(materialized, "0.1.0"), latest, { recursive: true });
	const manifestPath = join(latest, "theme/lienzo/manifest.json");
	const manifestItem = JSON.parse(readFileSync(manifestPath, "utf8"));
	for (const file of manifestItem.files as Array<{
		target: string;
		content: string;
	}>) {
		if (file.target.endsWith("/theme.json")) {
			const manifest = JSON.parse(file.content);
			manifest.version = "1.1.0";
			file.content = JSON.stringify(manifest, null, 2);
		}
	}
	writeFileSync(manifestPath, JSON.stringify(manifestItem));
	const buttonPath = join(latest, "component/lienzo/button.json");
	const buttonItem = JSON.parse(readFileSync(buttonPath, "utf8"));
	for (const file of buttonItem.files as Array<{ content: string }>)
		file.content += "\n// registry 0.2.0\n";
	writeFileSync(buttonPath, JSON.stringify(buttonItem));
	const cardPath = join(latest, "component/lienzo/card.json");
	const cardItem = JSON.parse(readFileSync(cardPath, "utf8"));
	for (const file of cardItem.files as Array<{ content: string }>)
		file.content += "\n// registry 0.2.0 card\n";
	writeFileSync(cardPath, JSON.stringify(cardItem));
	writeFileSync(
		join(materialized, "version.json"),
		JSON.stringify({ version: "0.2.0" }),
	);
	return {
		root: join(materialized, "0.1.0"),
		base,
		cleanup: () => rm(base, { recursive: true, force: true }),
	};
}
