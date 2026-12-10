"use client";

import { gsap } from "gsap";
import {
	type RefObject,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
} from "react";
import { SEGMENTED_MOTION } from "../../segmented/constants";

const useIsomorphicLayoutEffect =
	typeof window === "undefined" ? useEffect : useLayoutEffect;

export function useDockEntranceMotion(
	dockRef: RefObject<HTMLElement | null>,
	reducedMotion: boolean,
	transitionArrival = false,
): void {
	useIsomorphicLayoutEffect(() => {
		const dock = dockRef.current;
		if (!dock) return undefined;
		if (reducedMotion || transitionArrival) {
			dock.removeAttribute("data-dock-enter");
			return undefined;
		}
		const context = gsap.context(() => {
			gsap.to(dock, {
				y: 0,
				duration: 0.7,
				ease: "back.out(1.4)",
				delay: 0.7,
				overwrite: "auto",
				onComplete: () => {
					dock.removeAttribute("data-dock-enter");
					gsap.set(dock, { clearProps: "transform" });
				},
				onInterrupt: () => dock.removeAttribute("data-dock-enter"),
			});
		}, dock);
		return () => context.revert();
	}, [dockRef, reducedMotion, transitionArrival]);
}

export function useDockSearchMotion(
	labelRef: RefObject<HTMLElement | null>,
	focused: boolean,
	query: string,
	reducedMotion: boolean,
	desktop: boolean,
): void {
	const contextRef = useRef<gsap.Context | null>(null);
	const widthRef = useRef(280);
	useIsomorphicLayoutEffect(() => {
		const label = labelRef.current;
		if (!label) return undefined;
		contextRef.current = gsap.context(() => {}, label);
		return () => {
			contextRef.current?.revert();
			contextRef.current = null;
		};
	}, [labelRef]);
	useIsomorphicLayoutEffect(() => {
		const label = labelRef.current;
		if (!label) return;
		contextRef.current?.add(() => {
			if (!desktop) {
				gsap.killTweensOf(label);
				gsap.set(label, { clearProps: "width" });
				widthRef.current = 280;
				return;
			}
			const width = focused || query ? 360 : 280;
			if (reducedMotion) {
				gsap.set(label, { width });
			} else if (width !== widthRef.current) {
				gsap.to(label, {
					width,
					duration: 0.4,
					ease: "power3.out",
					overwrite: "auto",
				});
			}
			widthRef.current = width;
		});
	}, [labelRef, focused, query, reducedMotion, desktop]);
}

export function useDockVariantMotion(
	rootRef: RefObject<HTMLElement | null>,
	indicatorRef: RefObject<HTMLElement | null>,
	value: string,
	reducedMotion: boolean,
): void {
	const previousValue = useRef<string | null>(null);
	const sliding = useRef<gsap.core.Tween | null>(null);
	const contextRef = useRef<gsap.Context | null>(null);
	useIsomorphicLayoutEffect(() => {
		const root = rootRef.current;
		if (!root) return undefined;
		contextRef.current = gsap.context(() => {}, root);
		return () => {
			sliding.current?.kill();
			sliding.current = null;
			contextRef.current?.revert();
			contextRef.current = null;
		};
	}, [rootRef]);
	useIsomorphicLayoutEffect(() => {
		const root = rootRef.current;
		const indicator = indicatorRef.current;
		if (!root || !indicator) return undefined;
		const active = root.querySelector<HTMLElement>("[aria-checked='true']");
		if (!active) return undefined;
		const changed =
			previousValue.current !== null && previousValue.current !== value;
		previousValue.current = value;
		const rect = {
			x: active.offsetLeft,
			y: active.offsetTop,
			width: active.offsetWidth,
			height: active.offsetHeight,
		};
		contextRef.current?.add(() => {
			if (reducedMotion) {
				sliding.current?.kill();
				sliding.current = null;
				gsap.set(indicator, { ...rect, opacity: 1 });
				root.setAttribute("data-indicator-ready", "");
				return;
			}
			if (!changed) {
				gsap.set(indicator, { ...rect, opacity: 1 });
				root.setAttribute("data-indicator-ready", "");
				return;
			}
			sliding.current = gsap.to(indicator, {
				...rect,
				opacity: 1,
				...SEGMENTED_MOTION.indicator,
				overwrite: "auto",
				onComplete: () => {
					sliding.current = null;
					gsap.set(indicator, rect);
					root.setAttribute("data-indicator-ready", "");
				},
			});
		});
	}, [rootRef, indicatorRef, value, reducedMotion]);
	useEffect(() => {
		const root = rootRef.current;
		const indicator = indicatorRef.current;
		if (!root || !indicator || typeof ResizeObserver === "undefined")
			return undefined;
		const observer = new ResizeObserver(() => {
			const active = root.querySelector<HTMLElement>("[aria-checked='true']");
			if (!active) return;
			const rect = {
				x: active.offsetLeft,
				y: active.offsetTop,
				width: active.offsetWidth,
				height: active.offsetHeight,
			};
			const tween = sliding.current;
			contextRef.current?.add(() => {
				if (tween) {
					const duration = Math.max(0, tween.duration() - tween.time());
					tween.kill();
					sliding.current = gsap.to(indicator, {
						...rect,
						duration,
						ease: SEGMENTED_MOTION.indicator.ease,
						overwrite: "auto",
						onComplete: () => {
							sliding.current = null;
							gsap.set(indicator, rect);
						},
					});
				} else {
					gsap.set(indicator, rect);
				}
			});
		});
		observer.observe(root);
		return () => observer.disconnect();
	}, [rootRef, indicatorRef]);
}

export function useDockSizeMotion(
	valueRef: RefObject<HTMLElement | null>,
	reducedMotion: boolean,
): (direction: -1 | 1) => void {
	const contextRef = useRef<gsap.Context | null>(null);
	useIsomorphicLayoutEffect(() => {
		const valueNode = valueRef.current;
		if (!valueNode) return undefined;
		contextRef.current = gsap.context(() => {}, valueNode);
		return () => {
			contextRef.current?.revert();
			contextRef.current = null;
		};
	}, [valueRef]);
	return useCallback(
		(direction: -1 | 1) => {
			const valueNode = valueRef.current;
			if (!valueNode || reducedMotion) return;
			contextRef.current?.add(() => {
				gsap.fromTo(
					valueNode,
					{ y: 6 * direction, opacity: 0 },
					{
						y: 0,
						opacity: 1,
						duration: 0.2,
						ease: "power2.out",
						clearProps: "transform,opacity",
						overwrite: "auto",
					},
				);
			});
		},
		[valueRef, reducedMotion],
	);
}
