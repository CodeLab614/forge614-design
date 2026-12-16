export class HooksConfigParseError extends Error {
	constructor(path: string, options?: ErrorOptions) {
		super(
			`Cannot install hooks because ${path} contains invalid JSON. Fix that file first; no project files were changed.`,
			options,
		);
		this.name = "HooksConfigParseError";
	}
}

export function mergeHooksJson(existing: string | null, ours: object): string {
	let current: Record<string, unknown> = {};
	if (existing !== null) {
		try {
			const parsed: unknown = JSON.parse(existing);
			if (
				typeof parsed !== "object" ||
				parsed === null ||
				Array.isArray(parsed)
			)
				throw new Error("Expected a JSON object");
			current = parsed as Record<string, unknown>;
		} catch (error) {
			throw new HooksConfigParseError("hooks configuration", { cause: error });
		}
	}
	const incoming = ours as Record<string, unknown>;
	const merged = structuredClone(current);
	if (
		isRecord(merged.permissions) &&
		"allow" in merged.permissions &&
		!Array.isArray(merged.permissions.allow)
	)
		throw new Error(
			"Cannot install hooks because permissions.allow must be an array. Repair the existing settings file first; no project files were changed.",
		);
	const oldHooks = isRecord(merged.hooks) ? merged.hooks : {};
	const ourHooks = isRecord(incoming.hooks) ? incoming.hooks : {};
	const hooks = { ...oldHooks };
	for (const [event, groups] of Object.entries(ourHooks)) {
		const previous = Array.isArray(hooks[event])
			? (hooks[event] as unknown[])
			: [];
		const next = Array.isArray(groups) ? groups : [];
		const combined = [...previous];
		for (const group of next)
			if (
				!combined.some(
					(entry) => JSON.stringify(entry) === JSON.stringify(group),
				)
			)
				combined.push(group);
		hooks[event] = combined;
	}
	merged.hooks = hooks;
	for (const [key, value] of Object.entries(incoming))
		if (key === "permissions" && isRecord(value)) {
			const oldPermissions = isRecord(merged.permissions)
				? merged.permissions
				: {};
			const newPermissions = { ...oldPermissions };
			for (const [permissionKey, permissionValue] of Object.entries(value)) {
				if (permissionKey === "allow" && Array.isArray(permissionValue)) {
					const oldAllow = Array.isArray(newPermissions.allow)
						? newPermissions.allow
						: [];
					newPermissions.allow = [
						...new Set([...oldAllow, ...permissionValue]),
					];
				} else if (!(permissionKey in newPermissions))
					newPermissions[permissionKey] = permissionValue;
			}
			merged.permissions = newPermissions;
		} else if (key !== "hooks" && !(key in merged)) merged[key] = value;
	const serialized =
		"version" in incoming
			? {
					version: merged.version,
					...Object.fromEntries(
						Object.entries(merged).filter(
							([key]) => key !== "version" && key !== "hooks",
						),
					),
					hooks: merged.hooks,
				}
			: merged;
	return `${JSON.stringify(serialized, null, 2)}\n`;
}

export function removeHooksJsonCommand(
	current: string,
	prefix: string,
	removeAllow: string[] = [],
	preserveAllow: string[] = [],
): string | null {
	const parsed = JSON.parse(current) as Record<string, unknown>;
	const hooks = isRecord(parsed.hooks) ? parsed.hooks : {};
	for (const [event, groups] of Object.entries(hooks)) {
		if (!Array.isArray(groups)) continue;
		const kept = groups
			.map((group) => withoutCommand(group, prefix))
			.filter((group) => group !== undefined);
		if (kept.length) hooks[event] = kept;
		else delete hooks[event];
	}
	if (Object.keys(hooks).length) parsed.hooks = hooks;
	else delete parsed.hooks;
	if (removeAllow.length && isRecord(parsed.permissions)) {
		const permissions = parsed.permissions;
		if (Array.isArray(permissions.allow)) {
			const preserve = new Set(preserveAllow);
			const kept = permissions.allow.filter(
				(rule) =>
					typeof rule !== "string" ||
					!removeAllow.includes(rule) ||
					preserve.has(rule),
			);
			if (kept.length) permissions.allow = kept;
			else delete permissions.allow;
		}
		if (!Object.keys(permissions).length) delete parsed.permissions;
	}
	const keys = Object.keys(parsed);
	if (
		keys.every((key) => key === "version" || key === "hooks") &&
		!Object.keys(hooks).length
	)
		return null;
	return `${JSON.stringify(parsed, null, 2)}\n`;
}

function withoutCommand(value: unknown, prefix: string): unknown | undefined {
	if (Array.isArray(value))
		return value
			.map((item) => withoutCommand(item, prefix))
			.filter((item) => item !== undefined);
	if (!isRecord(value)) return value;
	if (typeof value.command === "string" && value.command.startsWith(prefix))
		return undefined;
	const result: Record<string, unknown> = {};
	for (const [key, item] of Object.entries(value)) {
		if (key === "hooks" && Array.isArray(item)) {
			const kept = item
				.map((entry) => withoutCommand(entry, prefix))
				.filter((entry) => entry !== undefined);
			if (kept.length) result[key] = kept;
			else if (
				Object.keys(value).some(
					(other) => other !== "hooks" && other !== "matcher",
				)
			)
				result[key] = kept;
		} else result[key] = item;
	}
	if (
		Array.isArray(value.hooks) &&
		!Array.isArray(result.hooks) &&
		Object.keys(result).every((key) => key === "matcher")
	)
		return undefined;
	return result;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
