"use client";

import { gsap } from "gsap";
import { useEffect, useLayoutEffect, useRef } from "react";
import { SHEET_MOTION } from "../constants";

const useIsomorphicLayoutEffect =
	typeof window === "undefined" ? useEffect : useLayoutEffect;

export function useSheetMotion({
	phase,
	reducedMotion,
	panel,
	scrim,
	dock,
	content,
	stage,
	onOpenComplete,
	onCloseComplete,
}: {
	readonly phase: "closed" | "opening" | "open" | "closing";
	readonly reducedMotion: boolean;
	readonly panel: HTMLElement | null;
	readonly scrim: HTMLElement | null;
	readonly dock: HTMLElement | null;
	readonly content?: HTMLElement | null;
	readonly stage?: HTMLElement | null;
	readonly onOpenComplete: () => void;
	readonly onCloseComplete: () => void;
}) {
	const contextRef = useRef<gsap.Context | null>(null);
	useIsomorphicLayoutEffect(() => {
		if (!panel || !scrim) return;
		const context = gsap.context(() => {}, panel);
		contextRef.current = context;
		return () => {
			context.revert();
			contextRef.current = null;
		};
	}, [panel, scrim]);

	useIsomorphicLayoutEffect(() => {
		if (!panel || !scrim) return;
		const animate = () => {
			if (reducedMotion) {
				gsap.set(panel, {
					x: phase === "closing" || phase === "closed" ? "110%" : 0,
				});
				gsap.set(scrim, {
					opacity: phase === "closing" || phase === "closed" ? 0 : 1,
				});
				if (dock) {
					gsap.killTweensOf(dock, "y");
					gsap.set(dock, {
						y: phase === "closing" || phase === "closed" ? 0 : 140,
					});
				}
				if (content) gsap.set(content, { y: 0, opacity: 1 });
				if (stage) gsap.set(stage, { scale: 1, opacity: 1, rotate: 0 });
				if (phase === "closing") onCloseComplete();
				if (phase === "opening") onOpenComplete();
				return;
			}
			if (phase === "opening") {
				if (panel.dataset.sheetAnimated !== "true")
					gsap.set(panel, { x: "110%" });
				gsap.to(panel, {
					...SHEET_MOTION.openPanel,
					overwrite: "auto",
					onComplete: onOpenComplete,
				});
				gsap.to(scrim, SHEET_MOTION.openScrim);
				if (dock) {
					gsap.killTweensOf(dock, "y");
					gsap.to(dock, SHEET_MOTION.dockOut);
				}
				if (content)
					gsap.from(content.children, {
						...SHEET_MOTION.content,
						delay: 0.12,
						clearProps: "transform,opacity",
					});
				if (stage)
					gsap.from(stage.querySelector("[data-base-icon]"), {
						...SHEET_MOTION.stage,
						delay: 0.18,
						clearProps: "transform",
					});
			} else if (phase === "closing") {
				gsap.to(panel, {
					...SHEET_MOTION.closePanel,
					overwrite: "auto",
					onComplete: onCloseComplete,
				});
				gsap.to(scrim, SHEET_MOTION.closeScrim);
				if (dock) gsap.to(dock, SHEET_MOTION.dockIn);
			}
			panel.dataset.sheetAnimated = "true";
		};
		if (contextRef.current) contextRef.current.add(animate);
		else animate();
	}, [
		phase,
		reducedMotion,
		panel,
		scrim,
		dock,
		content,
		stage,
		onOpenComplete,
		onCloseComplete,
	]);
}
