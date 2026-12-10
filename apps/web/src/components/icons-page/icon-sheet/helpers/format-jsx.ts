import type { AnyIconVariant } from "@forge614-design/icons";

export function formatJsx({
	name,
	variant,
	size,
	primary,
	secondary,
}: {
	readonly name: string;
	readonly variant: AnyIconVariant;
	readonly size: number;
	readonly primary?: string;
	readonly secondary?: string;
}): string {
	const props = [`size={${size}}`];
	if (primary && variant !== "Color") props.push(`color="${primary}"`);
	if (secondary && variant.startsWith("DuoTone")) {
		props.push(`secondaryColor="${secondary}"`);
	}
	props.push(`label="${name}"`);
	return `<${name}${variant} ${props.join(" ")} />`;
}
