"use client";

import { gsap } from "gsap";
import { type RefObject, useLayoutEffect, useRef } from "react";

export function useCategorySelectMotion(
	triggerRef: RefObject<HTMLElement | null>,
	popup: HTMLElement | null,
	open: boolean,
	reducedMotion: boolean,
): void {
	const contextRef = useRef<gsap.Context | null>(null);

	useLayoutEffect(() => {
		const trigger = triggerRef.current;
		if (!trigger) return undefined;
		const context = gsap.context(() => {}, trigger);
		contextRef.current = context;
		return () => {
			context.revert();
			contextRef.current = null;
		};
	}, [triggerRef]);

	useLayoutEffect(() => {
		const trigger = triggerRef.current;
		const chevron = trigger?.querySelector<HTMLElement>(
			"[data-category-chevron]",
		);
		const context = contextRef.current;
		if (!chevron || !context) return;
		context.add(() => {
			if (reducedMotion) {
				gsap.set(chevron, { rotate: open ? 180 : 0 });
				return;
			}
			gsap.to(chevron, {
				rotate: open ? 180 : 0,
				duration: 0.25,
				ease: "power2.out",
				overwrite: "auto",
			});
		});
	}, [open, reducedMotion, triggerRef]);

	useLayoutEffect(() => {
		if (!open || !popup || reducedMotion) return undefined;
		const context = gsap.context(() => {
			gsap.fromTo(
				popup,
				{ autoAlpha: 0, y: 6 },
				{
					autoAlpha: 1,
					y: 0,
					duration: 0.2,
					ease: "power2.out",
					overwrite: "auto",
				},
			);
		}, popup);
		return () => context.revert();
	}, [open, popup, reducedMotion]);
}
