import { gsap } from "gsap";
import * as React from "react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { SEGMENTED_MOTION } from "../constants";
import { getIndicatorRect } from "../helpers/get-indicator-rect";
import { getRevealWidths } from "../helpers/get-reveal-widths";

interface UseSegmentedMotionOptions {
	rootRef: React.RefObject<HTMLElement | null>;
	indicatorRef: React.RefObject<HTMLSpanElement | null>;
	value: string;
	display: "reveal" | "full";
	axis?: "x" | "both";
}

interface MotionState {
	previousValue: string | null;
	display: "reveal" | "full";
	axis: "x" | "both";
	hidden: boolean;
}

interface Measure {
	items: HTMLElement[];
	active: HTMLElement;
	widths: number[];
}

function measure(
	root: HTMLElement,
	display: "reveal" | "full",
): Measure | null {
	const items = Array.from(
		root.querySelectorAll<HTMLElement>("[data-segmented-item]"),
	);
	const active = root.querySelector<HTMLElement>("[data-segmented-selected]");
	const activeIndex = active ? items.indexOf(active) : -1;
	if (!active || activeIndex < 0) {
		return null;
	}
	const widths =
		display === "reveal"
			? getRevealWidths(root.clientWidth, items.length, activeIndex)
			: [];
	return { items, active, widths };
}

function paintItems({ items, widths }: Measure, display: string) {
	if (display === "reveal") {
		items.forEach((item, index) => {
			gsap.set(item, { width: widths[index] });
		});
	} else {
		gsap.set(items, { clearProps: "width" });
	}
}

function paint(
	indicator: HTMLElement,
	measured: Measure,
	display: string,
	axis: "x" | "both",
) {
	paintItems(measured, display);
	gsap.set(indicator, {
		...getIndicatorRect(measured.active, axis),
		opacity: 1,
	});
}

function fadeTo(indicator: HTMLElement, opacity: 0 | 1, instant: boolean) {
	if (instant) {
		gsap.set(indicator, { opacity });
		return;
	}
	gsap.to(indicator, { opacity, ...SEGMENTED_MOTION.fade });
}

function animate(
	indicator: HTMLElement,
	{ items, active, widths }: Measure,
	display: string,
	axis: "x" | "both",
) {
	const { indicator: slide, label, icon } = SEGMENTED_MOTION;
	const place = () => gsap.set(indicator, getIndicatorRect(active, axis));
	gsap.killTweensOf([indicator, ...items]);
	gsap.set(indicator, { opacity: 1 });
	if (display !== "reveal") {
		gsap.set(items, { clearProps: "width" });
		gsap.to(indicator, {
			...getIndicatorRect(active, axis),
			opacity: 1,
			...slide,
		});
		return;
	}
	items.forEach((item, index) => {
		gsap.to(item, {
			width: widths[index],
			duration: slide.duration,
			ease: slide.ease,
			...(item === active ? { onUpdate: place, onComplete: place } : {}),
		});
	});
	gsap.fromTo(
		active.querySelector("[data-segmented-label]"),
		{ opacity: 0, x: -6 },
		{ opacity: 1, x: 0, ...label, clearProps: "transform" },
	);
	gsap.fromTo(
		active.querySelector("[data-segmented-icon]"),
		{ ...icon.from },
		{
			rotate: 0,
			scale: 1,
			duration: icon.duration,
			ease: icon.ease,
			clearProps: "rotate,scale,transform",
		},
	);
}

/** Positions and animates the active background, respecting reduced motion and cleaning up on unmount. */
export function useSegmentedMotion({
	rootRef,
	indicatorRef,
	value,
	display,
	axis = "x",
}: UseSegmentedMotionOptions): void {
	const reducedMotion = useReducedMotion();
	const state = React.useRef<MotionState>({
		previousValue: null,
		display,
		axis,
		hidden: false,
	});

	React.useLayoutEffect(() => {
		const root = rootRef.current;
		const indicator = indicatorRef.current;
		const current = state.current;
		const changed =
			current.previousValue !== null && current.previousValue !== value;
		current.display = display;
		current.axis = axis;
		current.previousValue = value;
		if (!root || !indicator) {
			return undefined;
		}
		const measured = measure(root, display);
		if (!measured && current.hidden) {
			gsap.set(indicator, { opacity: 0 });
			return undefined;
		}
		const wasHidden = current.hidden;
		current.hidden = !measured;
		const context = gsap.context(() => {
			if (!measured) {
				fadeTo(indicator, 0, !changed || reducedMotion);
			} else if (wasHidden) {
				paintItems(measured, display);
				gsap.set(indicator, getIndicatorRect(measured.active, axis));
				fadeTo(indicator, 1, reducedMotion);
			} else if (changed && !reducedMotion) {
				animate(indicator, measured, display, axis);
			} else {
				paint(indicator, measured, display, axis);
			}
		}, root);
		return () => context.kill();
	}, [rootRef, indicatorRef, value, display, axis, reducedMotion]);

	React.useEffect(() => {
		const root = rootRef.current;
		const indicator = indicatorRef.current;
		if (!root || !indicator) {
			return undefined;
		}
		let first = true;
		const observer = new ResizeObserver(() => {
			if (first) {
				first = false;
				return;
			}
			const current = state.current;
			const measured = measure(root, current.display);
			if (!measured) {
				return;
			}
			gsap.killTweensOf([indicator, ...measured.items]);
			paint(indicator, measured, current.display, current.axis);
		});
		observer.observe(root);
		return () => observer.disconnect();
	}, [rootRef, indicatorRef]);
}
