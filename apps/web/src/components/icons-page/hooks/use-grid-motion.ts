"use client";

import { gsap } from "gsap";
import { Flip } from "gsap/Flip";
import { useCallback, useLayoutEffect, useRef } from "react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { isPageTransitionArrival } from "../../page-transitions";

let flipRegistered = false;

export function useGridMotion(
	gridRef: { current: HTMLDivElement | null },
	filterKey: string,
): (tiles: Element[]) => void {
	const reduced = useReducedMotion();
	const pendingState = useRef<ReturnType<typeof Flip.getState> | null>(null);
	const previousFilterKey = useRef(filterKey);
	const beginFilter = useCallback(
		(tiles: Element[]) => {
			if (reduced || !tiles.length) return;
			if (!flipRegistered) {
				gsap.registerPlugin(Flip);
				flipRegistered = true;
			}
			Flip.killFlipsOf(tiles);
			pendingState.current = Flip.getState(tiles);
		},
		[reduced],
	);

	useLayoutEffect(() => {
		const grid = gridRef.current;
		if (!grid) return;
		const tiles = Array.from(grid.querySelectorAll("[data-icon-tile]"));
		if (!flipRegistered) {
			gsap.registerPlugin(Flip);
			flipRegistered = true;
		}
		const context = gsap.context(() => {
			if (
				!reduced &&
				previousFilterKey.current === filterKey &&
				!pendingState.current
			) {
				gsap.from(
					tiles.filter((tile) => !tile.hasAttribute("hidden")),
					{
						y: 12,
						opacity: 0,
						duration: isPageTransitionArrival() ? 0.3 : 0.35,
						delay: isPageTransitionArrival() ? 0.15 : 0,
						stagger: {
							amount: isPageTransitionArrival()
								? Math.min(0.18, tiles.length * 0.004)
								: Math.min(0.5, tiles.length * 0.012),
						},
						ease: "power3.out",
						clearProps: "transform,opacity",
					},
				);
			}
			if (!reduced && pendingState.current) {
				Flip.from(pendingState.current, {
					duration: 0.45,
					ease: "power3.inOut",
					absolute: true,
					scale: false,
					onComplete: () =>
						grid.dispatchEvent(new Event("icons-flip-complete")),
				});
				pendingState.current = null;
			}
		}, grid);
		previousFilterKey.current = filterKey;
		return () => {
			context.revert();
			Flip.killFlipsOf(tiles);
		};
	}, [gridRef, filterKey, reduced]);

	return beginFilter;
}
