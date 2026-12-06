"use client";

import { ToggleGroup } from "@base-ui/react/toggle-group";
import { cn } from "@forge614-design/ui/lib/utils";
import * as React from "react";
import { toSingleValue } from "./helpers/to-single-value";
import { useSegmentedMotion } from "./hooks/use-segmented-motion";
import { SegmentedContext } from "./segmented-context";
import type { SegmentedProps } from "./types";

/** Single-choice toggle group with a sliding background and optional collapsed labels. */
export function Segmented({
	value,
	defaultValue,
	onValueChange,
	display = "reveal",
	disabled,
	className,
	indicatorAxis = "x",
	indicatorClassName,
	children,
	ref,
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

	const setRef = React.useCallback(
		(node: HTMLDivElement | null) => {
			rootRef.current = node;
			if (typeof ref === "function") {
				ref(node);
			} else if (ref) {
				ref.current = node;
			}
		},
		[ref],
	);

	const handleValueChange = (groupValue: string[]) => {
		toSingleValue(groupValue, (nextValue) => {
			setOwnValue(nextValue);
			onValueChange?.(nextValue);
		});
	};

	const context = React.useMemo(
		() => ({ display, value: current }),
		[display, current],
	);

	return (
		<ToggleGroup
			{...props}
			ref={setRef}
			aria-label={props["aria-label"]}
			value={current ? [current] : []}
			onValueChange={handleValueChange}
			multiple={false}
			orientation="horizontal"
			disabled={disabled}
			data-slot="segmented"
			data-display={display}
			className={cn(
				"bg-raised relative flex w-full rounded-[14px] p-1",
				className,
			)}
		>
			<span
				ref={indicatorRef}
				aria-hidden="true"
				className={cn(
					"bg-soft pointer-events-none absolute left-0 rounded-[11px] opacity-0",
					indicatorAxis === "both"
						? "top-0 h-auto"
						: "top-1 h-[calc(100%-8px)]",
					indicatorClassName,
				)}
			/>
			<SegmentedContext.Provider value={context}>
				{children}
			</SegmentedContext.Provider>
		</ToggleGroup>
	);
}
