"use client";

import { gsap } from "gsap";
import { useEffect, useRef } from "react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { magnifierScale } from "../helpers/magnifier-scale";

export function useMagnifier(gridRef: {
	current: HTMLDivElement | null;
}): void {
	const reduced = useReducedMotion();
	const frame = useRef(0);
	useEffect(() => {
		const grid = gridRef.current;
		if (!grid || reduced) return;
		const media = window.matchMedia("(pointer: fine)");
		const rects = new Map<HTMLElement, DOMRect>();
		const setters = new Map<HTMLElement, (value: number) => void>();
		const setterRefs = new WeakMap<HTMLElement, (value: number) => void>();
		let pointer: { x: number; y: number } | undefined;
		const context = gsap.context(() => {}, grid);

		const discard = (node: HTMLElement) => {
			setters.delete(node);
			rects.delete(node);
			gsap.killTweensOf(node);
		};
		const setterFor = (node: HTMLElement) => {
			let setter = setterRefs.get(node);
			if (!setter) {
				let createdSetter: (value: number) => void = () => {};
				context.add(() => {
					const scaleX = gsap.quickTo(node, "scaleX", {
						duration: 0.35,
						ease: "power3.out",
					});
					const scaleY = gsap.quickTo(node, "scaleY", {
						duration: 0.35,
						ease: "power3.out",
					});
					createdSetter = (value) => {
						scaleX(value);
						scaleY(value);
					};
				});
				setter = createdSetter;
				setterRefs.set(node, setter);
				setters.set(node, setter);
			}
			return setter;
		};
		const measure = () => {
			if (!media.matches) return;
			const nodes = Array.from(
				grid.querySelectorAll<HTMLElement>("[data-glyph-scale]"),
			);
			const live = new Set(nodes);
			for (const node of rects.keys()) {
				if (!live.has(node) || !node.isConnected) discard(node);
			}
			rects.clear();
			for (const node of nodes) {
				if (!node.isConnected) continue;
				rects.set(node, node.getBoundingClientRect());
			}
		};
		const magnify = () => {
			if (!pointer || !media.matches) return;
			for (const [node, rect] of rects) {
				const x = Math.max(rect.left - pointer.x, 0, pointer.x - rect.right);
				const y = Math.max(rect.top - pointer.y, 0, pointer.y - rect.bottom);
				setterFor(node)(magnifierScale(Math.hypot(x, y)));
			}
		};
		const scheduleMeasure = () => {
			if (!pointer) return;
			if (frame.current) return;
			frame.current = requestAnimationFrame(() => {
				frame.current = 0;
				measure();
				magnify();
			});
		};
		const resizeObserver = new ResizeObserver(scheduleMeasure);
		resizeObserver.observe(grid);
		const onMove = (event: PointerEvent) => {
			if (!media.matches || event.pointerType !== "mouse") return;
			pointer = { x: event.clientX, y: event.clientY };
			scheduleMeasure();
		};
		const reset = () => {
			pointer = undefined;
			for (const setter of setters.values()) setter(1);
		};
		const onMediaChange = () => {
			if (!media.matches) reset();
			else scheduleMeasure();
		};
		const onFlip = () => scheduleMeasure();
		grid.addEventListener("pointermove", onMove);
		grid.addEventListener("pointerleave", reset);
		grid.addEventListener("icons-flip-complete", onFlip);
		grid.addEventListener("icons-visible-change", onFlip);
		window.addEventListener("scroll", scheduleMeasure, { passive: true });
		media.addEventListener("change", onMediaChange);
		measure();
		return () => {
			grid.removeEventListener("pointermove", onMove);
			grid.removeEventListener("pointerleave", reset);
			grid.removeEventListener("icons-flip-complete", onFlip);
			grid.removeEventListener("icons-visible-change", onFlip);
			window.removeEventListener("scroll", scheduleMeasure);
			media.removeEventListener("change", onMediaChange);
			resizeObserver.disconnect();
			if (frame.current) cancelAnimationFrame(frame.current);
			for (const node of setters.keys()) gsap.killTweensOf(node);
			context.revert();
		};
	}, [gridRef, reduced]);
}
