"use client";

import { ICON_VARIANTS, type IconVariant } from "@forge614-design/icons";
import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import type { CSSProperties } from "react";
import type { IconResolver } from "../icon-tile";

export function SheetVariants({
	entry,
	variant,
	resolveIcon,
	onChange,
}: {
	readonly entry: IconCatalogEntry;
	readonly variant: IconVariant;
	readonly resolveIcon: IconResolver;
	readonly onChange: (variant: IconVariant) => void;
}) {
	const availableVariant = (entry.variants as readonly IconVariant[]).includes(
		variant,
	)
		? variant
		: ((entry.variants[0] as IconVariant | undefined) ?? ICON_VARIANTS[0]);
	return (
		<div
			className="grid grid-cols-[repeat(var(--columns),minmax(0,1fr))] gap-1.5 max-[480px]:grid-cols-[repeat(var(--mobile-columns),minmax(0,1fr))]"
			style={
				{
					"--columns": Math.max(1, entry.variants.length),
					"--mobile-columns": Math.max(1, Math.min(2, entry.variants.length)),
				} as CSSProperties
			}
		>
			{ICON_VARIANTS.filter((item) =>
				(entry.variants as readonly IconVariant[]).includes(item),
			).map((item) => {
				const Icon = resolveIcon(entry.name, item);
				return (
					<button
						key={item}
						type="button"
						aria-pressed={availableVariant === item}
						onClick={() => onChange(item)}
						style={{ color: "var(--icon-primary, var(--fg))" } as CSSProperties}
						className={`grid h-[74px] min-w-0 place-items-center gap-0.5 overflow-hidden rounded-[15px] pt-1.5 ${availableVariant === item ? "bg-[color-mix(in_srgb,var(--indigo)_16%,var(--surface))]" : "bg-surface"}`}
					>
						{Icon ? <Icon size={26} aria-hidden="true" /> : null}
						<span className="text-dim truncate font-mono text-[10.5px]">
							{item}
						</span>
					</button>
				);
			})}
		</div>
	);
}
