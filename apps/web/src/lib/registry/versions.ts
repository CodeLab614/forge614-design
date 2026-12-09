const VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function isRegistryVersion(value: string): boolean {
	return VERSION_PATTERN.test(value);
}

export function compareVersions(a: string, b: string): number {
	const left = a.split(".");
	const right = b.split(".");
	for (let index = 0; index < 3; index += 1) {
		const leftPart = left[index] ?? "0";
		const rightPart = right[index] ?? "0";
		if (leftPart.length !== rightPart.length) {
			return leftPart.length < rightPart.length ? -1 : 1;
		}
		if (leftPart !== rightPart) return leftPart < rightPart ? -1 : 1;
	}
	return 0;
}

export function latestVersion(names: readonly string[]): string | null {
	return names.filter(isRegistryVersion).sort(compareVersions).at(-1) ?? null;
}
