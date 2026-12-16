import type { AgentId } from "../lock";
import { adapters } from "./adapters";

export async function detectAgents(
	cwd: string,
	home: string,
): Promise<AgentId[]> {
	const ids: AgentId[] = [];
	for (const id of Object.keys(adapters) as AgentId[])
		if (await adapters[id].detect(cwd, home)) ids.push(id);
	return ids;
}
