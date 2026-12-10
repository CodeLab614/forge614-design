"use client";

import type { AnyIconVariant } from "@forge614-design/icons";
import { ICON_CATALOG } from "@forge614-design/icons/catalog";
import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import type { ComponentType } from "react";
import { useEffect, useSyncExternalStore } from "react";
import {
	getCachedIconData,
	getIconDataVersionSnapshot,
	requestIconData,
	subscribeIconData,
	subscribeIconDataCooldown,
	subscribeIconDataVersion,
} from "../../../lib/icons/icon-data-client";
import { IconGlyph } from "../icon-glyph";

export type {
	WebColorIconProps,
	WebDuoToneIconProps,
	WebExpandedOutlineIconProps,
	WebFillIconProps,
	WebOutlineIconProps,
} from "@forge614-design/icons";

export type WebIconProps =
	| import("@forge614-design/icons").WebColorIconProps
	| import("@forge614-design/icons").WebDuoToneIconProps
	| import("@forge614-design/icons").WebExpandedOutlineIconProps
	| import("@forge614-design/icons").WebFillIconProps
	| import("@forge614-design/icons").WebOutlineIconProps;

const VARIANT_SLUG: Record<AnyIconVariant, string> = {
	Fill: "fill",
	Outline: "outline",
	DuoTone: "duo-tone",
	DuoToneOutline: "duo-tone-outline",
	Mono: "mono",
	Color: "color",
};

const catalogByName = new Map(ICON_CATALOG.map((entry) => [entry.name, entry]));
const components = new Map<string, ComponentType<WebIconProps>>();
const visibleIcons = new Map<
	string,
	{ readonly slug: string; count: number }
>();
let visibilityEventsInstalled = false;
let visibilityTimer: ReturnType<typeof setTimeout> | undefined;

function checkVisibleIcons(): void {
	for (const [id, { slug }] of visibleIcons) {
		const tile = document.querySelector<HTMLElement>(
			`[data-icon-tile] [data-slug="${slug}"]`,
		);
		const bounds = tile?.getBoundingClientRect();
		if (bounds && bounds.bottom >= 0 && bounds.top <= window.innerHeight)
			requestIconData(id);
	}
}

function scheduleVisibilityCheck(): void {
	if (visibilityTimer) return;
	visibilityTimer = setTimeout(() => {
		visibilityTimer = undefined;
		checkVisibleIcons();
	}, 250);
}

function registerVisibleIcon(id: string, slug: string): () => void {
	const current = visibleIcons.get(id);
	visibleIcons.set(id, { slug, count: (current?.count ?? 0) + 1 });
	if (!visibilityEventsInstalled) {
		window.addEventListener("scroll", scheduleVisibilityCheck, {
			passive: true,
		});
		window.addEventListener("resize", scheduleVisibilityCheck);
		visibilityEventsInstalled = true;
	}
	return () => {
		const icon = visibleIcons.get(id);
		if (icon && icon.count > 1) icon.count -= 1;
		else visibleIcons.delete(id);
		if (visibleIcons.size === 0 && visibilityEventsInstalled) {
			window.removeEventListener("scroll", scheduleVisibilityCheck);
			window.removeEventListener("resize", scheduleVisibilityCheck);
			visibilityEventsInstalled = false;
		}
	};
}

subscribeIconDataCooldown(scheduleVisibilityCheck);

function IconDataGlyph({
	id,
	slug,
	variant,
	...props
}: WebIconProps & {
	readonly id: string;
	readonly slug: string;
	readonly variant: AnyIconVariant;
}) {
	const dataVersion = useSyncExternalStore(
		subscribeIconDataVersion,
		getIconDataVersionSnapshot,
		getIconDataVersionSnapshot,
	);
	const source = useSyncExternalStore(
		(listener) => subscribeIconData(id, listener),
		() => getCachedIconData(id),
		() => undefined,
	);
	// biome-ignore lint/correctness/useExhaustiveDependencies: Request the mounted icon again when the server data version changes.
	useEffect(() => {
		requestIconData(id);
	}, [dataVersion, id]);
	useEffect(() => registerVisibleIcon(id, slug), [id, slug]);
	return source ? (
		<IconGlyph source={source} variant={variant} {...props} />
	) : null;
}

function componentFor(
	id: string,
	slug: string,
	variant: AnyIconVariant,
): ComponentType<WebIconProps> {
	const key = `${id}\u0000${variant}`;
	const cached = components.get(key);
	if (cached) return cached;
	const component: ComponentType<WebIconProps> = (props) => (
		<IconDataGlyph id={id} slug={slug} variant={variant} {...props} />
	);
	components.set(key, component);
	return component;
}

export function lookupWebIcon(
	name: string,
	variant: AnyIconVariant,
): ComponentType<WebIconProps> | undefined {
	const entry = catalogByName.get(name);
	if (!entry?.variants.some((item) => item === variant)) return undefined;
	return componentFor(
		`${entry.slug}-${VARIANT_SLUG[variant]}`,
		entry.slug,
		variant,
	);
}

export function lookupCatalogIcon(
	entry: IconCatalogEntry,
	variant: AnyIconVariant,
): ComponentType<WebIconProps> | undefined {
	return lookupWebIcon(entry.name, variant);
}
