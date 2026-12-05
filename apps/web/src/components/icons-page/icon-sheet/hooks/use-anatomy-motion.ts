"use client";

import { gsap } from "gsap";
import { useEffect } from "react";

export function useAnatomyMotion({
	enabled,
	reducedMotion,
	grid,
}: {
	readonly enabled: boolean;
	readonly reducedMotion: boolean;
	readonly grid: HTMLDivElement | null;
}) {
	useEffect(() => {
		if (!enabled || reducedMotion || !grid) return;
		const context = gsap.context(() => {
			gsap.from(grid.querySelectorAll("[data-pixel]"), {
				opacity: 0,
				duration: 0.5,
				stagger: 0.006,
				ease: "power1.out",
			});
		}, grid);
		return () => context.revert();
	}, [enabled, reducedMotion, grid]);
}
