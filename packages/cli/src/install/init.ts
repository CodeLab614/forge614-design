import type { AgentId } from "../lock";
import { installTheme } from "./install";

export function initTheme(options: {
	cwd: string;
	theme: string;
	registry: string;
	agents: AgentId[];
	hookCommand: string;
	resolveConflict?: (
		file: string,
	) => "overwrite" | "abort" | Promise<"overwrite" | "abort">;
	installPackages?: (packages: string[]) => void | Promise<void>;
}) {
	return installTheme(options);
}
