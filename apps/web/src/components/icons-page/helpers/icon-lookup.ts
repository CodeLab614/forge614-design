import type {
	IconVariant,
	WebDuoToneIconProps,
	WebExpandedOutlineIconProps,
	WebFillIconProps,
	WebOutlineIconProps,
} from "@forge614-design/icons";
import * as webIcons from "@forge614-design/icons";
import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import type { ComponentType } from "react";

export type WebIconProps =
	| WebFillIconProps
	| WebOutlineIconProps
	| WebExpandedOutlineIconProps
	| WebDuoToneIconProps;

export function lookupWebIcon(
	name: string,
	variant: IconVariant,
): ComponentType<WebIconProps> | undefined {
	const componentName = `${name}${variant}`;
	const component = (webIcons as Record<string, unknown>)[componentName];
	return typeof component === "function"
		? (component as ComponentType<WebIconProps>)
		: undefined;
}

export function lookupCatalogIcon(
	entry: IconCatalogEntry,
	variant: IconVariant,
): ComponentType<WebIconProps> | undefined {
	return lookupWebIcon(entry.name, variant);
}
