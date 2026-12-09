"use client";

import { Toggle } from "@base-ui/react/toggle";
import { cn } from "@forge614-design/ui/lib/utils";
import { useSegmentedContext } from "../segmented-context";
import type { SegmentedItemProps } from "../types";

/** One labelled option in a Segmented selector. */
export function SegmentedItem({
	value,
	startIcon,
	children,
	className,
	...props
}: SegmentedItemProps) {
	const { display, value: current } = useSegmentedContext();
	const selected = current === value;
	const iconOnly = display === "reveal" && !selected;

	return (
		<Toggle
			{...props}
			value={value}
			data-segmented-item=""
			data-segmented-selected={selected ? "" : undefined}
			data-slot="segmented-item"
			className={cn(
				"text-dim focus-visible:outline-indigo data-[segmented-selected]:text-fg relative z-10 flex h-10 cursor-pointer items-center justify-center gap-[7px] overflow-hidden rounded-[11px] text-[13px] whitespace-nowrap transition-colors duration-250 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid disabled:cursor-not-allowed disabled:opacity-50 data-[segmented-selected]:font-medium",
				display === "reveal" ? "w-10 flex-none" : "min-w-0 flex-1",
				className,
			)}
		>
			{startIcon ? (
				<span
					data-segmented-icon=""
					className="inline-flex shrink-0 [&_svg]:size-[18px]"
				>
					{startIcon}
				</span>
			) : null}
			<span
				data-segmented-label=""
				className={cn(
					"inline-block",
					iconOnly && "sr-only",
					display === "full" && "min-w-0 truncate",
				)}
			>
				{children}
			</span>
		</Toggle>
	);
}
