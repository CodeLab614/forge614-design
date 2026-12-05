"use client";

import { useI18n } from "@forge614-design/i18n/react";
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
	const { t } = useI18n();
	const availableVariant = entry.variants.includes(variant)
		? variant
		: (entry.variants[0] ?? ICON_VARIANTS[0]);
	return (
		<div className="grid grid-cols-4 gap-1.5 max-[480px]:grid-cols-2">
			{ICON_VARIANTS.map((item) => {
				const available = entry.variants.includes(item);
				const Icon = resolveIcon(
					entry.name,
					available ? item : availableVariant,
				);
				return (
					<button
						key={item}
						type="button"
						disabled={!available}
						aria-pressed={availableVariant === item}
						title={available ? undefined : t("icons.missingVariantShort")}
						onClick={() => onChange(item)}
						style={{ color: "var(--icon-primary, var(--fg))" } as CSSProperties}
						className={`grid h-[74px] min-w-0 place-items-center gap-0.5 overflow-hidden rounded-[15px] pt-1.5 ${availableVariant === item ? "bg-[color-mix(in_srgb,var(--indigo)_16%,var(--surface))]" : "bg-surface"} ${available ? "" : "cursor-not-allowed opacity-35"}`}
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
