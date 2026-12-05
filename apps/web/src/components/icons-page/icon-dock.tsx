"use client";

import { useI18n } from "@forge614-design/i18n/react";
import { ICON_VARIANTS, type IconVariant } from "@forge614-design/icons";
import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import { RotateCcw, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ColorPicker } from "./color-picker/color-picker";
import type { IconResolver } from "./icon-tile";

const COLOR_PICKER_SLOTS = {
	primary: "primary",
	secondary: "secondary",
} as const;

export function IconDock({
	catalog,
	query,
	variant,
	size,
	primary,
	secondary,
	shown,
	resolveIcon,
	onQueryChange,
	onVariantChange,
	onSizeChange,
	onPrimaryChange,
	onSecondaryChange,
	onReset,
}: {
	readonly catalog: readonly IconCatalogEntry[];
	readonly query: string;
	readonly variant: IconVariant;
	readonly size: number;
	readonly primary?: string;
	readonly secondary?: string;
	readonly shown: number;
	readonly resolveIcon: IconResolver;
	readonly onQueryChange: (value: string) => void;
	readonly onVariantChange: (value: IconVariant) => void;
	readonly onSizeChange: (value: number) => void;
	readonly onPrimaryChange: (value?: string) => void;
	readonly onSecondaryChange: (value?: string) => void;
	readonly onReset: () => void;
}) {
	const { t } = useI18n();
	const searchRef = useRef<HTMLInputElement>(null);
	const variantRefs = useRef<Array<HTMLButtonElement | null>>([]);
	const dragRef = useRef<{
		pointerId: number;
		startX: number;
		startSize: number;
	} | null>(null);
	const [dragging, setDragging] = useState(false);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (
				event.key !== "/" ||
				event.defaultPrevented ||
				event.ctrlKey ||
				event.metaKey ||
				event.altKey
			)
				return;
			const target = event.target;
			if (
				target instanceof HTMLElement &&
				(target.isContentEditable ||
					/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
			)
				return;
			event.preventDefault();
			searchRef.current?.focus();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, []);

	const updateSize = (next: number) =>
		onSizeChange(Math.max(16, Math.min(48, next)));
	const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
		dragRef.current = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startSize: size,
		};
		event.currentTarget.setPointerCapture(event.pointerId);
		setDragging(true);
	};
	const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
		const drag = dragRef.current;
		if (drag?.pointerId === event.pointerId)
			updateSize(
				Math.round(drag.startSize + (event.clientX - drag.startX) / 6),
			);
	};
	const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
		if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
		setDragging(false);
	};

	return (
		<fieldset
			data-icons-dock=""
			aria-label={t("icons.dock.label")}
			className="fixed inset-x-0 bottom-5 z-30 mx-auto flex w-fit max-w-[calc(100vw-32px)] flex-wrap items-center gap-1.5 rounded-[22px] bg-[color-mix(in_srgb,var(--raised)_82%,transparent)] p-1.5 backdrop-blur-[20px] backdrop-saturate-[1.4]"
		>
			<label className="flex h-[46px] w-[280px] min-w-0 items-center gap-2.5 rounded-2xl bg-[color-mix(in_srgb,var(--surface)_70%,transparent)] pr-2.5 pl-3.5 transition-[width] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] max-[1023px]:w-full max-[639px]:focus-within:w-full lg:focus-within:w-[360px] focus-within:[&_kbd]:hidden">
				<Search aria-hidden="true" className="text-dim size-[17px] shrink-0" />
				<input
					ref={searchRef}
					aria-label={t("icons.search.label")}
					placeholder={t("icons.search.placeholder")}
					value={query}
					onChange={(event) => onQueryChange(event.target.value)}
					className="text-fg placeholder:text-dim min-w-0 flex-1 bg-transparent text-[14px] outline-none"
				/>
				<span className="text-dim shrink-0 font-mono text-[11px]">
					{t("icons.search.count", { shown, total: catalog.length })}
				</span>
				<kbd className="text-dim bg-soft hidden rounded-md px-[7px] py-0.5 font-mono text-[11px] min-[640px]:inline">
					/
				</kbd>
			</label>
			<div className="flex w-full min-w-0 flex-wrap items-center justify-center gap-1.5 lg:w-auto lg:flex-nowrap lg:justify-start">
				<div
					role="radiogroup"
					aria-label={t("icons.variant.label")}
					className="flex h-[46px] shrink-0 items-center gap-0.5 rounded-2xl bg-[color-mix(in_srgb,var(--surface)_70%,transparent)] p-[3px] max-[639px]:gap-0"
				>
					{ICON_VARIANTS.map((option, index) => {
						const sample = catalog.find((entry) =>
							entry.variants.includes(option),
						);
						const SampleIcon = sample
							? resolveIcon(sample.name, option)
							: undefined;
						return (
							// biome-ignore lint/a11y/useSemanticElements: The design requires button elements with radio semantics.
							<button
								key={option}
								type="button"
								role="radio"
								aria-checked={variant === option}
								aria-label={option}
								tabIndex={variant === option ? 0 : -1}
								ref={(node) => {
									variantRefs.current[index] = node;
								}}
								onClick={() => onVariantChange(option)}
								onKeyDown={(event) => {
									if (
										![
											"ArrowLeft",
											"ArrowRight",
											"ArrowUp",
											"ArrowDown",
										].includes(event.key)
									)
										return;
									event.preventDefault();
									const offset = ["ArrowRight", "ArrowDown"].includes(event.key)
										? 1
										: -1;
									const nextIndex =
										(index + offset + ICON_VARIANTS.length) %
										ICON_VARIANTS.length;
									const nextVariant = ICON_VARIANTS[nextIndex];
									if (!nextVariant) return;
									onVariantChange(nextVariant);
									variantRefs.current[nextIndex]?.focus();
								}}
								className={`group focus-visible:outline-indigo relative grid h-10 w-11 shrink-0 place-items-center rounded-xl outline-none focus-visible:outline-2 max-[639px]:w-9 ${variant === option ? "bg-soft text-fg" : "text-quiet hover:text-fg"}`}
							>
								{SampleIcon ? (
									<SampleIcon size={20} aria-hidden="true" />
								) : (
									<span aria-hidden="true" className="text-xl">
										◇
									</span>
								)}
								<span
									aria-hidden="true"
									className="bg-fg text-on-fg pointer-events-none absolute bottom-[calc(100%+12px)] left-1/2 -translate-x-1/2 rounded-[7px] px-2 py-1 font-mono text-[11px] whitespace-nowrap opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
								>
									{option}
								</span>
							</button>
						);
					})}
				</div>
				<div className="flex h-[46px] shrink-0 items-center gap-0 rounded-2xl bg-[color-mix(in_srgb,var(--surface)_70%,transparent)] p-[3px]">
					<button
						type="button"
						aria-label={t("icons.size.smaller")}
						onClick={() => updateSize(size - 2)}
						className="text-quiet hover:bg-soft hover:text-fg focus-visible:outline-indigo inline-flex size-8 items-center justify-center rounded-xl text-[17px] outline-none focus-visible:outline-2"
					>
						−
					</button>
					<div
						role="slider"
						tabIndex={0}
						aria-label={t("icons.size.label")}
						aria-valuemin={16}
						aria-valuemax={48}
						aria-valuenow={size}
						aria-valuetext={t("icons.size.value", { size })}
						onPointerDown={onPointerDown}
						onPointerMove={onPointerMove}
						onPointerUp={onPointerUp}
						onPointerCancel={onPointerUp}
						onKeyDown={(event) => {
							if (["ArrowRight", "ArrowUp"].includes(event.key)) {
								event.preventDefault();
								updateSize(size + 1);
							}
							if (["ArrowLeft", "ArrowDown"].includes(event.key)) {
								event.preventDefault();
								updateSize(size - 1);
							}
							if (event.key === "Home") {
								event.preventDefault();
								updateSize(16);
							}
							if (event.key === "End") {
								event.preventDefault();
								updateSize(48);
							}
						}}
						className={`text-fg focus-visible:outline-indigo flex h-10 min-w-16 cursor-ew-resize touch-none flex-row items-center justify-center gap-0.5 rounded-xl font-mono text-[15px] outline-none select-none focus-visible:outline-2 ${dragging ? "bg-soft" : "hover:bg-soft"}`}
					>
						<span className="flex items-baseline">
							<span>{size}</span>
							<small className="text-dim text-[11px]">
								{t("icons.size.unit")}
							</small>
						</span>
					</div>
					<button
						type="button"
						aria-label={t("icons.size.larger")}
						onClick={() => updateSize(size + 2)}
						className="text-quiet hover:bg-soft hover:text-fg focus-visible:outline-indigo inline-flex size-8 items-center justify-center rounded-xl text-[17px] outline-none focus-visible:outline-2"
					>
						+
					</button>
				</div>
				<div className="flex h-[46px] shrink-0 items-center gap-0.5 rounded-2xl bg-[color-mix(in_srgb,var(--surface)_70%,transparent)] p-[3px]">
					<ColorPicker
						label={COLOR_PICKER_SLOTS.primary}
						value={primary}
						onChange={onPrimaryChange}
					/>
					<ColorPicker
						label={COLOR_PICKER_SLOTS.secondary}
						value={secondary}
						onChange={onSecondaryChange}
					/>
				</div>
				<button
					type="button"
					aria-label={t("icons.reset")}
					onClick={onReset}
					className="text-dim hover:bg-soft hover:text-fg focus-visible:outline-indigo grid size-10 shrink-0 place-items-center rounded-xl outline-none focus-visible:outline-2"
				>
					<RotateCcw aria-hidden="true" className="size-[17px]" />
				</button>
			</div>
		</fieldset>
	);
}
