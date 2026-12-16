import { readLock } from "../lock";
import { installTheme } from "./install";

export async function updateTheme(
	cwd: string,
	options: {
		resolve: (file: string, diff: string) => Promise<"keep" | "take">;
		registry?: string;
		resolveConflict?: (
			file: string,
		) => "overwrite" | "abort" | Promise<"overwrite" | "abort">;
		installPackages?: (packages: string[]) => void | Promise<void>;
		writeFileAtomically?: (path: string, content: string) => Promise<void>;
	},
) {
	const lock = await readLock(cwd);
	if (!lock) throw new Error("No theme is installed. Run init first.");
	const registry = options.registry ?? unpinRegistry(lock.registryUrl);
	return installTheme({
		cwd,
		theme: lock.theme,
		registry,
		agents: lock.agents,
		hookCommand: lock.hookCommand,
		resolve: options.resolve,
		resolveConflict: options.resolveConflict,
		installPackages: options.installPackages,
		writeFileAtomically: options.writeFileAtomically,
	});
}

export function unpinRegistry(source: string): string {
	if (/^(?:https?:|file:)/.test(source)) {
		const url = new URL(source);
		url.pathname = url.pathname.replace(
			/\/(?:\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\/?$/,
			"",
		);
		return url.href.replace(/\/$/, "");
	}
	return source.replace(/[\\/]\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?[\\/]*$/, "");
}
