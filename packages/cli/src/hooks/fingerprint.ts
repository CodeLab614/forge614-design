import { fingerprint } from "../fingerprint";

export function hookEntriesFingerprint(
	content: string,
	id: string,
	hookCommand: string,
): string {
	const value = JSON.parse(content) as Record<string, unknown>;
	const hooks =
		value.hooks && typeof value.hooks === "object"
			? (value.hooks as Record<string, unknown>)
			: {};
	const prefix = `${hookCommand} hook ${id} `;
	const entries = Object.entries(hooks)
		.flatMap(([event, groups]) =>
			(Array.isArray(groups) ? groups : [])
				.filter((group) => containsCommand(group, prefix))
				.map((group) => ({ event, group })),
		)
		.sort(
			(a, b) =>
				a.event.localeCompare(b.event) ||
				JSON.stringify(a.group).localeCompare(JSON.stringify(b.group)),
		);
	return fingerprint(JSON.stringify(entries));
}

function containsCommand(value: unknown, prefix: string): boolean {
	if (Array.isArray(value))
		return value.some((item) => containsCommand(item, prefix));
	if (typeof value !== "object" || value === null) return false;
	const record = value as Record<string, unknown>;
	return (
		(typeof record.command === "string" && record.command.startsWith(prefix)) ||
		Object.values(record).some((item) => containsCommand(item, prefix))
	);
}
