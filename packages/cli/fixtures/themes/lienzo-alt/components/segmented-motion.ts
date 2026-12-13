/// <reference lib="dom" />

import { gsap } from "gsap";
import * as React from "react";
import { getIndicatorRect } from "./get-indicator-rect";
import { getRevealWidths } from "./get-reveal-widths";

interface Options {
	rootRef: React.RefObject<HTMLElement | null>;
	indicatorRef: React.RefObject<HTMLElement | null>;
	value: string;
	display: "reveal" | "full";
	axis?: "x" | "both";
}

interface MotionState {
	previousValue: string | null;
	context: gsap.Context | null;
	resizeObserver: ResizeObserver | null;
	display: Options["display"];
	axis: "x" | "both";
	hidden: boolean;
	sliding: boolean;
	slideTween: gsap.core.Tween | null;
}

const motion = {
	indicator: { duration: 0.45, ease: "power3.out" },
	fade: { duration: 0.2, ease: "power2.out" },
	label: { duration: 0.35, delay: 0.08, ease: "power2.out" },
	icon: {
		duration: 0.5,
		ease: "back.out(2)",
		from: { rotate: -60, scale: 0.7 },
	},
} as const;

function measure(root: HTMLElement, display: Options["display"]) {
	const items = Array.from(
		root.querySelectorAll<HTMLElement>("[data-segmented-item]"),
	);
	const active = root.querySelector<HTMLElement>("[data-segmented-selected]");
	if (!active) return null;
	const activeIndex = items.indexOf(active);
	if (activeIndex < 0) return null;
	const widths =
		display === "reveal"
			? getRevealWidths(root.clientWidth, items.length, activeIndex)
			: [];
	return { items, active, widths };
}

function paint(
	gsapInstance: typeof gsap,
	root: HTMLElement,
	indicator: HTMLElement,
	display: Options["display"],
	axis: Options["axis"],
) {
	const measured = measure(root, display);
	if (!measured) {
		gsapInstance.set(indicator, { opacity: 0 });
		return;
	}
	if (display === "reveal") {
		for (const [index, item] of measured.items.entries()) {
			gsapInstance.set(item, { width: measured.widths[index] });
		}
	} else gsapInstance.set(measured.items, { clearProps: "width" });
	gsapInstance.set(indicator, {
		...getIndicatorRect(measured.active, axis),
		opacity: 1,
	});
}

/** Keeps one GSAP context for the component lifetime so value changes preserve the previous indicator position. */
export function createSegmentedMotionHook(gsapInstance: typeof gsap = gsap) {
	return function useSegmentedMotion({
		rootRef,
		indicatorRef,
		value,
		display,
		axis = "x",
	}: Options): void {
		const state = React.useRef<MotionState>({
			previousValue: null,
			context: null,
			resizeObserver: null,
			display,
			axis,
			hidden: false,
			sliding: false,
			slideTween: null,
		});
		const reducedMotion = React.useRef(false);

		React.useLayoutEffect(() => {
			const root = rootRef.current;
			const indicator = indicatorRef.current;
			if (!root || !indicator) return;
			const media = window.matchMedia("(prefers-reduced-motion: reduce)");
			const updateReduced = () => {
				reducedMotion.current = media.matches;
			};
			updateReduced();
			media.addEventListener("change", updateReduced);
			const current = state.current;
			current.context = gsapInstance.context(() => {}, root);
			current.resizeObserver = new ResizeObserver(() => {
				const measured = measure(root, current.display);
				if (!measured) return;
				if (current.sliding && current.slideTween) {
					const remaining = Math.max(
						0,
						current.slideTween.duration() - current.slideTween.time(),
					);
					current.slideTween = gsapInstance.to(indicator, {
						...getIndicatorRect(measured.active, current.axis),
						duration: remaining,
						ease: motion.indicator.ease,
						overwrite: "auto",
						onComplete: () => {
							current.sliding = false;
							current.slideTween = null;
							gsapInstance.set(
								indicator,
								getIndicatorRect(measured.active, current.axis),
							);
						},
					});
					return;
				}
				gsapInstance.killTweensOf([indicator, ...measured.items]);
				current.sliding = false;
				current.slideTween = null;
				paint(gsapInstance, root, indicator, current.display, current.axis);
			});
			current.resizeObserver.observe(root);
			return () => {
				media.removeEventListener("change", updateReduced);
				current.resizeObserver?.disconnect();
				current.context?.revert();
				current.context = null;
			};
		}, [rootRef, indicatorRef]);

		React.useLayoutEffect(() => {
			const root = rootRef.current;
			const indicator = indicatorRef.current;
			const current = state.current;
			current.display = display;
			current.axis = axis;
			if (!root || !indicator || !current.context) return;
			const changed =
				current.previousValue !== null && current.previousValue !== value;
			current.previousValue = value;
			const measured = measure(root, display);
			if (!measured) {
				const wasHidden = current.hidden;
				current.hidden = true;
				current.context.add(() => {
					if (wasHidden || !changed || reducedMotion.current) {
						gsapInstance.set(indicator, { opacity: 0 });
					} else {
						gsapInstance.to(indicator, { opacity: 0, ...motion.fade });
					}
				});
				return;
			}
			const wasHidden = current.hidden;
			current.hidden = false;
			if (wasHidden || reducedMotion.current || !changed) {
				current.context.add(() => {
					paint(gsapInstance, root, indicator, display, axis);
					if (wasHidden && !reducedMotion.current)
						gsapInstance.fromTo(
							indicator,
							{ opacity: 0 },
							{ opacity: 1, ...motion.fade },
						);
				});
				return;
			}
			current.context.add(() => {
				gsapInstance.killTweensOf([indicator, ...measured.items]);
				gsapInstance.set(indicator, { opacity: 1 });
				if (display === "full") {
					gsapInstance.set(measured.items, { clearProps: "width" });
					current.sliding = true;
					current.slideTween = gsapInstance.to(indicator, {
						...getIndicatorRect(measured.active, axis),
						...motion.indicator,
						onComplete: () => {
							current.sliding = false;
							current.slideTween = null;
							gsapInstance.set(
								indicator,
								getIndicatorRect(measured.active, axis),
							);
						},
					});
				} else {
					for (const [index, item] of measured.items.entries()) {
						gsapInstance.to(item, {
							width: measured.widths[index],
							...motion.indicator,
							...(item === measured.active
								? {
										onUpdate: () =>
											gsapInstance.set(
												indicator,
												getIndicatorRect(measured.active, axis),
											),
										onComplete: () =>
											gsapInstance.set(
												indicator,
												getIndicatorRect(measured.active, axis),
											),
									}
								: {}),
						});
					}
					const label = measured.active.querySelector("[data-segmented-label]");
					const icon = measured.active.querySelector("[data-segmented-icon]");
					if (label)
						gsapInstance.fromTo(
							label,
							{ opacity: 0, x: -6 },
							{ opacity: 1, x: 0, ...motion.label, clearProps: "transform" },
						);
					if (icon)
						gsapInstance.fromTo(icon, motion.icon.from, {
							rotate: 0,
							scale: 1,
							duration: motion.icon.duration,
							ease: motion.icon.ease,
							clearProps: "rotate,scale,transform",
						});
				}
			});
		}, [rootRef, indicatorRef, value, display, axis]);
	};
}

export const useSegmentedMotion = createSegmentedMotionHook();
