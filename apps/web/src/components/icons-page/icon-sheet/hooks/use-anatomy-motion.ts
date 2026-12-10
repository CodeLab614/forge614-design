"use client";

import { gsap } from "gsap";
import { useEffect, useRef } from "react";

export function useAnatomyMotion({
	enabled,
	reducedMotion,
	grid,
}: {
	readonly enabled: boolean;
	readonly reducedMotion: boolean;
	readonly grid: HTMLDivElement | null;
}) {
	const previousEnabled = useRef(enabled);
	useEffect(() => {
		const changed = previousEnabled.current !== enabled;
		previousEnabled.current = enabled;
		if (!grid || !changed || reducedMotion) return;
		const baseIcon = grid.querySelector("[data-base-icon]");
		const anatomyLayer = grid.querySelector('[data-anatomy-layer="grid"]');
		if (!baseIcon || !anatomyLayer) return;
		const context = gsap.context(() => {
			gsap.fromTo(
				baseIcon,
				{ opacity: enabled ? 1 : 0 },
				{ opacity: enabled ? 0 : 1, duration: 0.22, ease: "power1.out" },
			);
			gsap.fromTo(
				anatomyLayer,
				{ opacity: enabled ? 0 : 1 },
				{ opacity: enabled ? 1 : 0, duration: 0.22, ease: "power1.out" },
			);
			if (enabled) {
				gsap.from(grid.querySelectorAll("[data-pixel]"), {
					opacity: 0,
					duration: 0.5,
					stagger: 0.006,
					ease: "power1.out",
				});
			}
		}, grid);
		return () => context.revert();
	}, [enabled, reducedMotion, grid]);
}
