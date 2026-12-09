"use client";

import type { IconVariant } from "@forge614-design/icons";
import { gsap } from "gsap";
import { useLayoutEffect, useRef } from "react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";

export function useGridRepaint(
	gridRef: { current: HTMLDivElement | null },
	variant: IconVariant,
): void {
	const reduced = useReducedMotion();
	const previousVariant = useRef(variant);
	useLayoutEffect(() => {
		const grid = gridRef.current;
		const changed = previousVariant.current !== variant;
		previousVariant.current = variant;
		if (!grid || !changed || reduced) return;
		const glyphs = grid.querySelectorAll("[data-glyph-repaint] svg");
		const context = gsap.context(() => {
			gsap.from(glyphs, {
				scale: 0.6,
				opacity: 0,
				duration: 0.45,
				ease: "back.out(2)",
				stagger: { each: 0.008, grid: "auto", from: "center" },
				clearProps: "transform,opacity",
			});
		}, grid);
		return () => context.revert();
	}, [gridRef, reduced, variant]);
}
