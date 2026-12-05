"use client";

import { useEffect, useRef } from "react";
import type { HsvColor } from "../helpers/color";

const clamp = (value: number, min: number, max: number) =>
	Math.min(max, Math.max(min, value));

export function useColorDrag(
	saturationBrightness: HTMLDivElement | null,
	hue: HTMLDivElement | null,
	hsv: HsvColor,
	onChange: (next: HsvColor) => void,
): void {
	const hsvRef = useRef(hsv);
	const onChangeRef = useRef(onChange);
	hsvRef.current = hsv;
	onChangeRef.current = onChange;
	useEffect(() => {
		if (!saturationBrightness || !hue) return;
		const emit = (next: HsvColor) => {
			hsvRef.current = next;
			onChangeRef.current(next);
		};
		const updateSaturationBrightness = (event: PointerEvent) => {
			const rect = saturationBrightness.getBoundingClientRect();
			if (!rect.width || !rect.height) return;
			emit({
				...hsvRef.current,
				s: clamp((event.clientX - rect.left) / rect.width, 0, 1),
				v: 1 - clamp((event.clientY - rect.top) / rect.height, 0, 1),
			});
		};
		const updateHue = (event: PointerEvent) => {
			const rect = hue.getBoundingClientRect();
			if (!rect.width) return;
			emit({
				...hsvRef.current,
				h: clamp(((event.clientX - rect.left) / rect.width) * 360, 0, 359.9),
			});
		};
		const bindPointer = (
			node: HTMLDivElement,
			update: (event: PointerEvent) => void,
		) => {
			let pointerId: number | undefined;
			const onDown = (event: PointerEvent) => {
				pointerId = event.pointerId;
				node.setPointerCapture(pointerId);
				update(event);
			};
			const onMove = (event: PointerEvent) => {
				if (event.pointerId === pointerId) update(event);
			};
			const onUp = (event: PointerEvent) => {
				if (event.pointerId === pointerId) pointerId = undefined;
			};
			node.addEventListener("pointerdown", onDown);
			node.addEventListener("pointermove", onMove);
			node.addEventListener("pointerup", onUp);
			node.addEventListener("pointercancel", onUp);
			return () => {
				node.removeEventListener("pointerdown", onDown);
				node.removeEventListener("pointermove", onMove);
				node.removeEventListener("pointerup", onUp);
				node.removeEventListener("pointercancel", onUp);
			};
		};
		const onSaturationBrightnessKeyDown = (event: KeyboardEvent) => {
			const step = event.shiftKey ? 0.1 : 0.01;
			const next = { ...hsvRef.current };
			if (event.key === "ArrowRight")
				next.s = clamp(Number((next.s + step).toFixed(2)), 0, 1);
			else if (event.key === "ArrowLeft")
				next.s = clamp(Number((next.s - step).toFixed(2)), 0, 1);
			else if (event.key === "ArrowUp")
				next.v = clamp(Number((next.v + step).toFixed(2)), 0, 1);
			else if (event.key === "ArrowDown")
				next.v = clamp(Number((next.v - step).toFixed(2)), 0, 1);
			else return;
			event.preventDefault();
			emit(next);
		};
		const onHueKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
			event.preventDefault();
			const step = event.shiftKey ? 10 : 1;
			emit({
				...hsvRef.current,
				h: clamp(
					hsvRef.current.h + (event.key === "ArrowRight" ? step : -step),
					0,
					359.9,
				),
			});
		};
		const removeSaturationBrightness = bindPointer(
			saturationBrightness,
			updateSaturationBrightness,
		);
		const removeHue = bindPointer(hue, updateHue);
		saturationBrightness.addEventListener(
			"keydown",
			onSaturationBrightnessKeyDown,
		);
		hue.addEventListener("keydown", onHueKeyDown);
		return () => {
			removeSaturationBrightness();
			removeHue();
			saturationBrightness.removeEventListener(
				"keydown",
				onSaturationBrightnessKeyDown,
			);
			hue.removeEventListener("keydown", onHueKeyDown);
		};
	}, [hue, saturationBrightness]);
}
