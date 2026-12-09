import type * as React from "react";

export type SegmentedDisplay = "reveal" | "full";

export type SegmentedProps = Omit<
	React.ComponentProps<"div">,
	"defaultValue" | "aria-label"
> & {
	value?: string;
	defaultValue?: string;
	onValueChange?: (value: string) => void;
	display?: SegmentedDisplay;
	indicatorAxis?: "x" | "both";
	indicatorClassName?: string;
	"aria-label": string;
	disabled?: boolean;
};

export interface SegmentedItemProps
	extends Omit<React.ComponentProps<"button">, "value" | "type" | "children"> {
	value: string;
	startIcon?: React.ReactNode;
	children: React.ReactNode;
}

export interface SegmentedContextValue {
	display: SegmentedDisplay;
	value: string;
}
