"use client";

import { Popover } from "@base-ui/react/popover";
import { useI18n } from "@forge614-design/i18n/react";
import { Pipette } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { COLOR_PRESETS, DEFAULT_PICKER_COLORS } from "./constants";
import type { HsvColor } from "./helpers/color";
import {
	hexToHsv,
	hsvToHex,
	isLightColor,
	nextHsv,
	normalizeHex,
} from "./helpers/color";
import { applyThemeColor } from "./helpers/color-picker-actions";
import { type HexFieldState, hexFieldReducer } from "./helpers/hex-field";
import { useColorDrag } from "./hooks/use-color-drag";

interface EyeDropperResult {
	sRGBHex: string;
}

interface EyeDropperLike {
	open: () => Promise<EyeDropperResult>;
}

type EyeDropperWindow = Window & { EyeDropper: new () => EyeDropperLike };

export function ColorPicker({
	value,
	onChange,
	label,
}: {
	readonly value?: string;
	readonly onChange: (value?: string) => void;
	readonly label: "primary" | "secondary";
}) {
	const { t } = useI18n();
	const [open, setOpen] = useState(false);
	const currentHex = value ? normalizeHex(value) : undefined;
	const labelText = t(`icons.color.${label}`);
	const colorLabel = t(`icons.color.${label}Label`);

	return (
		<Popover.Root open={open} onOpenChange={(nextOpen) => setOpen(nextOpen)}>
			<Popover.Trigger
				type="button"
				aria-label={colorLabel}
				className="text-quiet hover:text-fg data-[popup-open]:text-fg data-[popup-open]:bg-soft focus-visible:outline-indigo flex h-10 items-center gap-2 rounded-xl px-1 text-[13px] outline-none focus-visible:outline-2 min-[640px]:px-[9px] min-[640px]:pr-3"
			>
				<span
					aria-hidden="true"
					className="relative grid size-[22px] shrink-0 place-items-center rounded-[8px]"
					style={{
						background:
							currentHex ??
							"conic-gradient(from 45deg, var(--fg) 0 50%, var(--dim) 0 100%)",
					}}
				>
					{currentHex ? (
						<span
							aria-hidden="true"
							className="size-1 rounded-full"
							style={{
								backgroundColor: isLightColor(currentHex)
									? "var(--ink)"
									: "var(--fg)",
							}}
						/>
					) : null}
				</span>
				<span className="sr-only min-[640px]:not-sr-only">{labelText}</span>
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner side="top" sideOffset={12} align="center">
					<Popover.Popup
						aria-label={t("icons.color.picker")}
						className="bg-raised text-fg grid w-[268px] gap-3 rounded-[22px] p-3.5 outline-none"
					>
						<ColorPickerPanel
							value={currentHex}
							onChange={onChange}
							label={label}
						/>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

/** The panel mounts with Popup so its node-dependent effects attach when opened. */
export function ColorPickerPanel({
	value,
	onChange,
	label,
}: {
	readonly value?: string;
	readonly onChange: (value?: string) => void;
	readonly label: "primary" | "secondary";
}) {
	const { t } = useI18n();
	const [hsv, setHsv] = useState<HsvColor>(() =>
		hexToHsv(value ?? DEFAULT_PICKER_COLORS[label]),
	);
	const [hexField, setHexField] = useState<HexFieldState>(() => ({
		text: value?.slice(1).toUpperCase() ?? "",
		currentColor: value,
	}));
	const [saturationBrightnessNode, setSaturationBrightnessNode] =
		useState<HTMLDivElement | null>(null);
	const [hueNode, setHueNode] = useState<HTMLDivElement | null>(null);
	const [hasEyeDropper, setHasEyeDropper] = useState(false);
	const saturationBrightnessRef = useCallback(setSaturationBrightnessNode, []);
	const hueRef = useCallback(setHueNode, []);
	const labelText = t(`icons.color.${label}Label`);

	const applyHsv = useCallback(
		(next: HsvColor) => {
			setHsv(next);
			const nextHex = hsvToHex(next);
			setHexField((state) =>
				hexFieldReducer(state, { type: "select", color: nextHex }),
			);
			onChange(nextHex);
		},
		[onChange],
	);
	useColorDrag(saturationBrightnessNode, hueNode, hsv, applyHsv);

	useEffect(() => {
		setHasEyeDropper("EyeDropper" in window);
	}, []);

	const selectColor = (hex: string) => {
		const normalized = normalizeHex(hex);
		if (!normalized) return;
		setHsv((previous) => nextHsv(previous, normalized));
		setHexField((state) =>
			hexFieldReducer(state, { type: "select", color: normalized }),
		);
		onChange(normalized);
	};
	const resetToTheme = () => {
		setHexField((state) => hexFieldReducer(state, { type: "theme" }));
		applyThemeColor(onChange);
	};
	const pickFromScreen = async () => {
		try {
			const result = await new (
				window as unknown as EyeDropperWindow
			).EyeDropper().open();
			selectColor(result.sRGBHex);
		} catch {
			// Cancelled or unavailable: retain the current color silently.
		}
	};
	const shownHex = hsvToHex(hsv);
	const saturation = Math.round(hsv.s * 100);
	const brightness = Math.round(hsv.v * 100);
	const hue = Math.min(359, Math.round(hsv.h));

	return (
		<>
			<div className="flex items-center justify-between text-[14px] font-medium">
				{labelText}
				<button
					type="button"
					onClick={resetToTheme}
					className="bg-surface text-quiet hover:bg-soft hover:text-fg focus-visible:outline-indigo rounded-lg px-2 py-1 text-xs outline-none focus-visible:outline-2"
				>
					{t("icons.color.useTheme")}
				</button>
			</div>
			<div
				ref={saturationBrightnessRef}
				role="slider"
				tabIndex={0}
				aria-label={t("icons.color.saturationBrightness")}
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={saturation}
				aria-valuetext={t("icons.color.saturationBrightnessValue", {
					saturation,
					brightness,
				})}
				className="focus-visible:outline-indigo relative h-[150px] cursor-crosshair touch-none rounded-[14px] outline-none focus-visible:outline-2"
				style={{
					background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))`,
				}}
			>
				{/* Excepción aprobada por la persona el 2026-12-05: el tirador debe verse sobre cualquier color. */}
				<span
					aria-hidden="true"
					className="outline-ink pointer-events-none absolute size-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white outline-2"
					style={{ left: `${saturation}%`, top: `${100 - brightness}%` }}
				/>
			</div>
			<div
				ref={hueRef}
				role="slider"
				tabIndex={0}
				aria-label={t("icons.color.hue")}
				aria-valuemin={0}
				aria-valuemax={359}
				aria-valuenow={hue}
				aria-valuetext={`${hue}°`}
				className="focus-visible:outline-indigo relative h-[14px] cursor-ew-resize touch-none rounded-[14px] outline-none focus-visible:outline-2"
				style={{
					background:
						"linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
				}}
			>
				{/* Excepción aprobada por la persona el 2026-12-05: el tirador debe verse sobre cualquier color. */}
				<span
					aria-hidden="true"
					className="outline-ink pointer-events-none absolute top-1/2 size-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white outline-2"
					style={{ left: `${(hsv.h / 360) * 100}%` }}
				/>
			</div>
			<div className="flex items-center gap-1.5">
				<span
					aria-hidden="true"
					className="size-9 shrink-0 rounded-[10px]"
					style={{ background: shownHex }}
				/>
				<label className="bg-surface text-quiet flex h-9 min-w-0 flex-1 items-center gap-1 rounded-[10px] px-2.5 font-mono text-[13px]">
					<span aria-hidden="true">#</span>
					<input
						aria-label={t("icons.color.hex")}
						value={hexField.text}
						maxLength={7}
						autoCapitalize="characters"
						spellCheck={false}
						onChange={(event) => {
							const text = event.target.value;
							const normalized = normalizeHex(text);
							setHexField((state) =>
								hexFieldReducer(state, { type: "change", text }),
							);
							if (normalized) {
								setHsv((previous) => nextHsv(previous, normalized));
								onChange(normalized);
							}
						}}
						onBlur={() =>
							setHexField((state) => hexFieldReducer(state, { type: "blur" }))
						}
						className="text-fg min-w-0 flex-1 bg-transparent uppercase outline-none"
					/>
				</label>
				{hasEyeDropper ? (
					<button
						type="button"
						aria-label={t("icons.color.eyedropper")}
						onClick={pickFromScreen}
						className="bg-surface text-quiet hover:text-fg focus-visible:outline-indigo grid size-9 shrink-0 place-items-center rounded-[10px] outline-none focus-visible:outline-2"
					>
						<Pipette aria-hidden="true" className="size-4" />
					</button>
				) : null}
			</div>
			<div className="grid grid-cols-8 gap-1.5">
				{COLOR_PRESETS.map((preset) => {
					const selected = hexField.currentColor === preset;
					return (
						<button
							key={preset}
							type="button"
							aria-label={preset}
							aria-pressed={selected}
							onClick={() => selectColor(preset)}
							className="focus-visible:outline-indigo relative aspect-square rounded-lg transition-transform outline-none hover:scale-110 focus-visible:outline-2"
							style={{ backgroundColor: preset }}
						>
							{selected ? (
								<span
									aria-hidden="true"
									className="absolute top-1/2 left-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full"
									style={{
										backgroundColor: isLightColor(preset)
											? "var(--ink)"
											: "var(--fg)",
									}}
								/>
							) : null}
						</button>
					);
				})}
			</div>
		</>
	);
}
