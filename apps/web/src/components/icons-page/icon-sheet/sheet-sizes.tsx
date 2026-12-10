"use client";

import type { AnyIconVariant } from "@forge614-design/icons";
import type { IconResolver } from "../icon-tile";

const SIZES = [16, 20, 24, 32, 48] as const;

export function SheetSizes({
	name,
	variant,
	resolveIcon,
}: {
	readonly name: string;
	readonly variant: AnyIconVariant;
	readonly resolveIcon: IconResolver;
}) {
	const Icon = resolveIcon(name, variant);
	return (
		<div className="bg-surface flex items-end justify-between rounded-[15px] px-[18px] pt-3.5 pb-3 text-[color:var(--icon-primary,var(--fg))]">
			{SIZES.map((size) => (
				<div
					key={size}
					className="text-dim grid justify-items-center gap-1 font-mono text-[10.5px]"
				>
					{Icon ? <Icon size={size} aria-hidden="true" /> : null}
					<span>{size}</span>
				</div>
			))}
		</div>
	);
}
