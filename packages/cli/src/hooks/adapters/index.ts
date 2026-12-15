import type { AgentId } from "../../lock";
import { claudeCodeAdapter } from "./claude-code";
import { codexAdapter } from "./codex";
import { cursorAdapter } from "./cursor";
export const adapters = {
	"claude-code": claudeCodeAdapter,
	codex: codexAdapter,
	cursor: cursorAdapter,
};
export function getAdapter(id: AgentId) {
	return adapters[id];
}
