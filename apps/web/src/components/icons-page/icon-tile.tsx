"use client";

import { ICON_VARIANTS, type IconVariant } from "@forge614-design/icons";
import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import type { ComponentType } from "react";
import type { WebIconProps } from "./helpers/icon-lookup";

export type IconResolver = (
	name: string,
	variant: IconVariant,
) => ComponentType<WebIconProps> | undefined;

export function IconTile({
	entry,
	variant,
	size,
	selected,
	hidden,
	tabIndex,
	resolveIcon,
	labelMissing,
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
	readonly labelMissing: string;
	readonly onOpen: () => void;
	readonly onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
}) {
	const missing =
		!entry.variants.includes(variant) || !resolveIcon(entry.name, variant);
	const fallbackVariant = ICON_VARIANTS.find(
		(candidate) =>
			entry.variants.includes(candidate) && resolveIcon(entry.name, candidate),
	);
	const Icon =
		resolveIcon(entry.name, variant) ??
		(fallbackVariant ? resolveIcon(entry.name, fallbackVariant) : undefined);
	const missingId = `missing-${entry.slug}`;

	return (
		<li hidden={hidden} data-icon-tile="" className="list-none">
			<button
				type="button"
				aria-label={entry.name}
				aria-describedby={missing ? missingId : undefined}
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
					<span
						data-glyph-scale=""
						className="grid place-items-center"
						style={{ opacity: missing ? 0.35 : 1 }}
					>
						{Icon ? (
							<Icon size={size} aria-hidden="true" />
						) : (
							<span aria-hidden="true" className="text-dim text-2xl">
								◇
							</span>
						)}
					</span>
				</span>
				<span
					className={`text-dim absolute right-0 bottom-3 left-0 truncate px-[10px] text-center font-mono text-[11px] ${selected ? "!text-indigo" : ""}`}
				>
					{entry.slug}
				</span>
				{missing ? (
					<span id={missingId} className="text-dim sr-only">
						{labelMissing}
					</span>
				) : null}
			</button>
		</li>
	);
}
