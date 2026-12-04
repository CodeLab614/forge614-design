import { gsap } from "gsap";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { LOCALE_OVERLAY_MOTION } from "../constants";
import { remainingVisibleMs } from "../remaining-visible-ms";

interface OverlayElements {
	readonly card: RefObject<HTMLElement | null>;
	readonly spinner: RefObject<SVGSVGElement | null>;
}

export function useLocaleOverlayMotion(
	rootRef: RefObject<HTMLDivElement | null>,
	active: boolean,
	elements: OverlayElements,
): boolean {
	const reducedMotion = useReducedMotion();
	const cardRef = elements.card;
	const spinnerRef = elements.spinner;
	const [visible, setVisible] = useState(active);
	const contextRef = useRef<gsap.Context | null>(null);
	const shownAtRef = useRef<number | null>(null);
	const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const spinnerTweenRef = useRef<gsap.core.Tween | null>(null);
	const exitTweenRef = useRef<gsap.core.Tween | null>(null);

	useLayoutEffect(() => {
		const root = rootRef.current;
		if (!root) return undefined;
		contextRef.current = gsap.context(() => {}, root);

		return () => {
			if (timeoutRef.current !== null) clearTimeout(timeoutRef.current);
			spinnerTweenRef.current?.kill();
			exitTweenRef.current?.kill();
			contextRef.current?.revert();
			contextRef.current = null;
		};
	}, [rootRef]);

	useLayoutEffect(() => {
		const context = contextRef.current;
		const veil = rootRef.current;
		const card = cardRef.current;
		const spinner = spinnerRef.current;
		if (!context || !veil || !card || !spinner) return;

		if (active) {
			if (timeoutRef.current !== null) {
				clearTimeout(timeoutRef.current);
				timeoutRef.current = null;
			}
			exitTweenRef.current?.kill();
			exitTweenRef.current = null;
			if (shownAtRef.current === null) shownAtRef.current = Date.now();
			setVisible(true);
			context.add("show", () => {
				if (reducedMotion) {
					gsap.set(veil, { opacity: 1 });
					gsap.set(card, { y: 0, scale: 1, opacity: 1 });
					return;
				}

				gsap.fromTo(veil, { opacity: 0 }, LOCALE_OVERLAY_MOTION.veilIn);
				gsap.fromTo(
					card,
					LOCALE_OVERLAY_MOTION.cardIn.from,
					LOCALE_OVERLAY_MOTION.cardIn.to,
				);
				spinnerTweenRef.current = gsap.to(
					spinner,
					LOCALE_OVERLAY_MOTION.spinner,
				);
			})();
			return;
		}

		if (shownAtRef.current === null || timeoutRef.current !== null) return;
		const wait = remainingVisibleMs(
			shownAtRef.current,
			Date.now(),
			LOCALE_OVERLAY_MOTION.minVisibleMs,
		);
		timeoutRef.current = setTimeout(() => {
			timeoutRef.current = null;
			spinnerTweenRef.current?.kill();
			spinnerTweenRef.current = null;
			if (reducedMotion) {
				gsap.set(veil, { opacity: 0 });
				setVisible(false);
				shownAtRef.current = null;
				return;
			}

			context.add("exit", () => {
				exitTweenRef.current = gsap.to(veil, {
					...LOCALE_OVERLAY_MOTION.veilOut,
					onComplete: () => {
						setVisible(false);
						shownAtRef.current = null;
						exitTweenRef.current = null;
					},
				});
			})();
		}, wait);
	}, [active, cardRef, reducedMotion, rootRef, spinnerRef]);

	return visible;
}
