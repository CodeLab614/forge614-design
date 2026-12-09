"use client";

import type { AnyIconVariant, IconVariant } from "@forge614-design/icons";
import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import type { ComponentType } from "react";
import type { WebIconProps } from "./helpers/icon-lookup";
import { tileVariant } from "./helpers/tile-variant";

export type IconResolver = (
	name: string,
	variant: AnyIconVariant,
) => ComponentType<WebIconProps> | undefined;

export function IconTile({
	entry,
	variant,
	size,
	selected,
	hidden,
	tabIndex,
	resolveIcon,
	onOpen,
	onKeyDown,
}: {
	readonly entry: IconCatalogEntry;
	readonly variant: IconVariant;
	readonly size: number;
	readonly selected: boolean;
	readonly hidden?: boolean;
	readonly tabIndex: number;
	readonly resolveIcon: IconResolver;
	readonly onOpen: () => void;
	readonly onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
}) {
	const Icon = resolveIcon(entry.name, tileVariant(entry, variant));

	return (
		<li hidden={hidden} data-icon-tile="" className="list-none">
			<button
				type="button"
				aria-label={entry.name}
				tabIndex={tabIndex}
				data-slug={entry.slug}
				onClick={onOpen}
				onKeyDown={onKeyDown}
				data-tile-button=""
				className={`bg-surface text-fg focus-visible:outline-indigo hover:bg-raised relative grid h-[132px] w-[136px] place-items-center overflow-hidden rounded-[20px] transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 ${selected ? "!bg-raised" : ""}`}
			>
				<span
					data-glyph-repaint=""
					className="mt-[-14px] grid place-items-center"
					style={{ color: "var(--icon-primary, currentColor)" }}
				>
					<span data-glyph-scale="" className="grid place-items-center">
						{Icon ? <Icon size={size} aria-hidden="true" /> : null}
					</span>
				</span>
				<span
					className={`text-dim absolute right-0 bottom-3 left-0 truncate px-[10px] text-center font-mono text-[11px] ${selected ? "!text-indigo" : ""}`}
				>
					{entry.slug}
				</span>
			</button>
		</li>
	);
}
