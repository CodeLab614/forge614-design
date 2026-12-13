"use client";

import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import * as React from "react";
import { cn } from "@/lib/utils";
import { useSegmentedMotion } from "./segmented-motion";

interface SegmentedContextValue {
	display: "reveal" | "full";
	value: string;
}
const SegmentedContext = React.createContext<SegmentedContextValue | null>(
	null,
);

export interface SegmentedProps
	extends Omit<
		React.ComponentProps<typeof ToggleGroup>,
		"value" | "defaultValue" | "onValueChange"
	> {
	"aria-label": string;
	value?: string;
	defaultValue?: string;
	onValueChange?: (value: string) => void;
	display?: "reveal" | "full";
	indicatorAxis?: "x" | "both";
}

export function Segmented({
	value,
	defaultValue,
	onValueChange,
	display = "reveal",
	indicatorAxis = "x",
	className,
	children,
	...props
}: SegmentedProps) {
	const [ownValue, setOwnValue] = React.useState(defaultValue ?? "");
	const current = value ?? ownValue;
	const rootRef = React.useRef<HTMLDivElement | null>(null);
	const indicatorRef = React.useRef<HTMLSpanElement | null>(null);
	useSegmentedMotion({
		rootRef,
		indicatorRef,
		value: current,
		display,
		axis: indicatorAxis,
	});
	const handleValueChange = (values: string[]) => {
		const nextValue = values[0];
		if (!nextValue) return;
		setOwnValue(nextValue);
		onValueChange?.(nextValue);
	};
	return (
		<ToggleGroup
			{...props}
			ref={rootRef}
			value={current ? [current] : []}
			onValueChange={handleValueChange}
			multiple={false}
			orientation="horizontal"
			data-slot="segmented"
			data-display={display}
			className={cn(
				"bg-raised rounded-segmented p-segmented relative flex w-full",
				className,
			)}
		>
			<span
				ref={indicatorRef}
				aria-hidden="true"
				className={cn(
					"bg-soft left-zero rounded-indicator pointer-events-none absolute opacity-0",
					indicatorAxis === "both" ? "inset-y-zero" : "inset-y-segmented",
				)}
			/>
			<SegmentedContext.Provider value={{ display, value: current }}>
				{children}
			</SegmentedContext.Provider>
		</ToggleGroup>
	);
}

export interface SegmentedItemProps
	extends Omit<React.ComponentProps<typeof Toggle>, "value"> {
	value: string;
	startIcon?: React.ReactNode;
}

export function SegmentedItem({
	value,
	startIcon,
	children,
	className,
	...props
}: SegmentedItemProps) {
	const context = React.useContext(SegmentedContext);
	if (!context)
		throw new Error("SegmentedItem must be rendered inside Segmented.");
	const selected = context.value === value;
	const iconOnly = context.display === "reveal" && !selected;
	return (
		<Toggle
			{...props}
			value={value}
			data-segmented-item=""
			data-segmented-selected={selected ? "" : undefined}
			data-slot="segmented-item"
			className={cn(
				"text-dim focus-visible:outline-indigo data-[segmented-selected]:text-fg h-segmented-item gap-segmented-gap rounded-indicator text-segmented relative z-10 flex cursor-pointer items-center justify-center overflow-hidden whitespace-nowrap transition-colors duration-250 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid disabled:cursor-not-allowed disabled:opacity-50 data-[segmented-selected]:font-medium",
				context.display === "reveal"
					? "w-segmented-item flex-none"
					: "min-w-zero flex-1",
				className,
			)}
		>
			{startIcon ? (
				<span
					data-segmented-icon=""
					className="[&_svg]:size-indicator-icon inline-flex shrink-0"
				>
					{startIcon}
				</span>
			) : null}
			<span
				data-segmented-label=""
				className={cn(
					"inline-block",
					iconOnly && "sr-only",
					context.display === "full" && "min-w-zero truncate",
				)}
			>
				{children}
			</span>
		</Toggle>
	);
}
