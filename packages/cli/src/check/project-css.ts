import type postcss from "postcss";

export function collectProjectClasses(root: postcss.Root): Set<string> {
	const classes = new Set<string>();
	root.walkRules((rule) => {
		for (const match of rule.selector.matchAll(
			/(?:^|[^\\])\.((?:\\.|[\w-])+)/g,
		)) {
			const className = match[1];
			if (className) classes.add(unescapeSelectorClass(className));
		}
	});
	root.walkAtRules("utility", (rule) => {
		const name = rule.params.trim().split(/\s+/, 1)[0];
		if (name) classes.add(name);
	});
	return classes;
}

export function projectUtilities(root: postcss.Root): string[] {
	const utilities: string[] = [];
	root.walkAtRules("utility", (rule) => {
		utilities.push(rule.toString());
	});
	return utilities;
}

export function isProjectClass(
	className: string,
	classes: Set<string>,
): boolean {
	if (classes.has(className)) return true;
	for (const definition of classes) {
		if (
			definition.endsWith("*") &&
			className.startsWith(definition.slice(0, -1))
		)
			return true;
	}
	return false;
}

function unescapeSelectorClass(value: string): string {
	return value.replace(
		/\\([\da-f]{1,6})\s?|\\(.)/gi,
		(_match, hex, char: string) =>
			hex ? String.fromCodePoint(Number.parseInt(hex, 16)) : char,
	);
}
