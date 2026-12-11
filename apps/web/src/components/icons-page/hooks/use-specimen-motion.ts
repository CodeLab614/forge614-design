"use client";

import { gsap } from "gsap";
import { useCallback, useLayoutEffect, useRef } from "react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { isPageTransitionArrival } from "../../page-transitions";
import { SPECIMEN_MOTION } from "../constants";

const DRAWABLE_SHAPES = "path, circle, rect, line, polyline, polygon, ellipse";

export function useSpecimenMotion(
	panelRef: { current: HTMLButtonElement | null },
	hasOutline: boolean,
	hasDuoTone: boolean,
	onComplete: () => void,
	enabled = true,
	cycleKey = 0,
): {
	onPointerEnter: () => void;
	onPointerLeave: () => void;
	onFocus: (focusVisible: boolean) => void;
	onBlur: () => void;
} {
	const reduced = useReducedMotion();
	const completeRef = useRef(onComplete);
	completeRef.current = onComplete;
	const timelineRef = useRef<gsap.core.Timeline | undefined>(undefined);
	const visibleRef = useRef(true);
	const pointerPausedRef = useRef(false);
	const focusPausedRef = useRef(false);
	const syncPlayback = useCallback(() => {
		const timeline = timelineRef.current;
		if (!timeline) return;
		if (
			visibleRef.current &&
			!pointerPausedRef.current &&
			!focusPausedRef.current
		) {
			timeline.resume();
		} else {
			timeline.pause();
		}
	}, []);
	const onPointerEnter = useCallback(() => {
		pointerPausedRef.current = true;
		syncPlayback();
	}, [syncPlayback]);
	const onPointerLeave = useCallback(() => {
		pointerPausedRef.current = false;
		syncPlayback();
	}, [syncPlayback]);
	const onFocus = useCallback(
		(focusVisible: boolean) => {
			focusPausedRef.current = focusVisible;
			syncPlayback();
		},
		[syncPlayback],
	);
	const onBlur = useCallback(() => {
		focusPausedRef.current = false;
		syncPlayback();
	}, [syncPlayback]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: cycleKey intentionally rebuilds the animation for each displayed icon cycle.
	useLayoutEffect(() => {
		const arriving = isPageTransitionArrival();
		const panel = panelRef.current;
		if (!panel || reduced || !enabled) return;
		const draw = panel.querySelector<HTMLElement>("[data-specimen-draw]");
		const filled = panel.querySelector<HTMLElement>("[data-specimen-filled]");
		const name = panel.querySelector<HTMLElement>("[data-specimen-name]");
		let timeline: gsap.core.Timeline | undefined;
		const context = gsap.context(() => {
			if (arriving) {
				gsap.from(panel, {
					y: 12,
					opacity: 0,
					duration: 0.45,
					delay: 0.15,
					ease: "power3.out",
					clearProps: "transform,opacity",
					overwrite: "auto",
				});
			}
			if (hasOutline && draw) {
				const shapes = Array.from(
					draw.querySelectorAll<SVGGeometryElement>(DRAWABLE_SHAPES),
				);
				for (const shape of shapes) {
					let length: number = SPECIMEN_MOTION.fallbackLength;
					try {
						length = shape.getTotalLength() || SPECIMEN_MOTION.fallbackLength;
					} catch {
						length = SPECIMEN_MOTION.fallbackLength;
					}
					const strokeWidth =
						shape.getAttribute("stroke-width") ||
						SPECIMEN_MOTION.strokeWidthFallback;
					const initial: gsap.TweenVars = {
						stroke: "currentColor",
						strokeWidth,
						strokeDasharray: length,
						strokeDashoffset: length,
					};
					if (shape.getAttribute("fill") === "currentColor") {
						initial.fillOpacity = 0;
					}
					gsap.set(shape, initial);
				}
			}

			if (filled && hasDuoTone) {
				gsap.set(filled, {
					opacity: hasOutline ? 0 : 1,
					scale: hasOutline ? SPECIMEN_MOTION.initialFilledScale : 1,
					transformOrigin: "50% 50%",
				});
			}

			timeline = gsap.timeline({
				delay: arriving ? 0.15 : 0,
				onComplete: () => completeRef.current(),
			});
			if (hasOutline && draw) {
				const shapes = Array.from(
					draw.querySelectorAll<SVGGeometryElement>(DRAWABLE_SHAPES),
				);
				if (shapes.length > 0) {
					timeline.to(
						shapes,
						arriving
							? {
									...SPECIMEN_MOTION.draw,
									duration: 0.44,
									stagger: 0.035,
									ease: "power3.out",
								}
							: SPECIMEN_MOTION.draw,
					);
				}
				if (hasDuoTone && filled && shapes.length > 0) {
					timeline.to(shapes, SPECIMEN_MOTION.fill, SPECIMEN_MOTION.fillAt);
					timeline.to(
						draw,
						SPECIMEN_MOTION.hideDraw,
						SPECIMEN_MOTION.hideDrawAt,
					);
					timeline.to(
						filled,
						SPECIMEN_MOTION.showFilled,
						SPECIMEN_MOTION.showFilledAt,
					);
				}
			} else if (filled && hasDuoTone) {
				timeline.to(filled, SPECIMEN_MOTION.staticFilled);
			}
			if (name)
				timeline.from(name, SPECIMEN_MOTION.name, SPECIMEN_MOTION.nameAt);
			if (filled && hasDuoTone) {
				timeline.to(
					filled,
					SPECIMEN_MOTION.fadeFilled,
					SPECIMEN_MOTION.fadeFilledAt,
				);
			} else if (draw) {
				timeline.to(draw, SPECIMEN_MOTION.fadeDraw, SPECIMEN_MOTION.fadeDrawAt);
			}
		}, panel);
		timelineRef.current = timeline;

		const observer = new IntersectionObserver(([entry]) => {
			if (!timeline || !entry) return;
			visibleRef.current = entry.isIntersecting;
			syncPlayback();
		});
		observer.observe(panel);

		return () => {
			timelineRef.current = undefined;
			context.revert();
			observer.disconnect();
		};
	}, [
		cycleKey,
		enabled,
		hasDuoTone,
		hasOutline,
		panelRef,
		reduced,
		syncPlayback,
	]);

	return { onPointerEnter, onPointerLeave, onFocus, onBlur };
}
