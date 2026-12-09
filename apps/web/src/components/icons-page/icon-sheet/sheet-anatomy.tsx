"use client";

import { useI18n } from "@forge614-design/i18n/react";
import type { AnyIconVariant } from "@forge614-design/icons";
import { type CSSProperties, useCallback, useEffect, useState } from "react";
import type { IconResolver } from "../icon-tile";
import { useAnatomyMotion } from "./hooks/use-anatomy-motion";

export function SheetAnatomy({
	name,
	variant,
	brand,
	resolveIcon,
	reducedMotion,
	onSvg,
	onStage,
	primary,
	secondary,
}: {
	readonly name: string;
	readonly variant: AnyIconVariant;
	readonly brand: boolean;
	readonly resolveIcon: IconResolver;
	readonly reducedMotion: boolean;
	readonly onSvg: (node: SVGSVGElement | null) => void;
	readonly onStage: (node: HTMLDivElement | null) => void;
	readonly primary?: string;
	readonly secondary?: string;
}) {
	const { t } = useI18n();
	const [enabled, setEnabled] = useState(false);
	const [grid, setGrid] = useState<HTMLDivElement | null>(null);
	const Icon = resolveIcon(name, variant);
	const iconKey = `${name}-${variant}`;
	const stageRef = useCallback(
		(node: HTMLDivElement | null) => {
			setGrid(node);
			onStage(node);
		},
		[onStage],
	);
	useEffect(() => {
		if (grid) grid.dataset.iconKey = iconKey;
		onSvg(grid?.querySelector("svg") ?? null);
	}, [grid, iconKey, onSvg]);

	useAnatomyMotion({ enabled, reducedMotion, grid });

	return (
		<div className="grid gap-2">
			<div
				ref={stageRef}
				data-sheet-stage=""
				className="bg-ink relative grid h-[240px] place-items-center overflow-hidden rounded-[22px]"
				style={
					{
						"--icon-primary": primary ?? "var(--fg)",
						"--icon-secondary": secondary ?? "var(--indigo)",
						backgroundImage:
							"radial-gradient(circle,var(--dot) 1px,transparent 1.4px),radial-gradient(50% 60% at 50% 45%,var(--glow),transparent 70%)",
						backgroundSize: "16px 16px, auto",
					} as CSSProperties
				}
			>
				{Icon ? (
					<Icon
						size={96}
						aria-hidden="true"
						style={{ color: "var(--icon-primary, var(--fg))" }}
					/>
				) : null}
				{enabled ? (
					<svg
						aria-hidden="true"
						className="pointer-events-none absolute top-1/2 left-1/2 size-[196px] -translate-x-1/2 -translate-y-1/2"
						viewBox="0 0 24 24"
					>
						<path
							data-pixel=""
							fillRule="evenodd"
							d="M0 0h24v24H0z M2 2v20h20V2z"
							fill="color-mix(in srgb,#f07a7a 10%,transparent)"
						/>
						{Array.from({ length: 23 }, (_, index) => index + 1).flatMap(
							(index) => [
								<path
									key={`v-${index}`}
									data-pixel=""
									d={`M${index} 0v24`}
									stroke="var(--fg)"
									strokeOpacity=".09"
									vectorEffect="non-scaling-stroke"
								/>,
								<path
									key={`h-${index}`}
									data-pixel=""
									d={`M0 ${index}h24`}
									stroke="var(--fg)"
									strokeOpacity=".09"
									vectorEffect="non-scaling-stroke"
								/>,
							],
						)}
						<circle
							data-pixel=""
							cx="12"
							cy="12"
							r="10"
							fill="none"
							stroke="var(--indigo)"
							strokeOpacity=".55"
							strokeDasharray="3 3"
						/>
						<rect
							data-pixel=""
							x="3"
							y="3"
							width="18"
							height="18"
							rx="2"
							fill="none"
							stroke="var(--indigo)"
							strokeOpacity=".55"
							strokeDasharray="3 3"
						/>
						{Icon && !brand ? (
							<g
								data-pixel=""
								color="var(--fg)"
								style={{ "--icon-secondary": "var(--indigo)" } as CSSProperties}
							>
								<Icon size={24} aria-hidden="true" />
							</g>
						) : null}
					</svg>
				) : null}
			</div>
			<div className="flex items-center justify-between">
				<button
					type="button"
					aria-pressed={enabled}
					onClick={() => setEnabled((value) => !value)}
					className="text-quiet flex items-center gap-2 text-[13px]"
				>
					<span
						className={`relative h-[18px] w-[30px] rounded-full ${enabled ? "bg-indigo" : "bg-surface"}`}
					>
						<span
							className={`bg-fg absolute top-[3px] size-3 rounded-full transition-transform ${enabled ? "translate-x-3" : "translate-x-[3px]"}`}
						/>
					</span>
					{t("icons.anatomy")}
				</button>
				{enabled && !brand ? (
					<fieldset
						className="text-dim flex items-center gap-2 text-xs"
						aria-label={t("icons.anatomy")}
					>
						<span className="bg-fg size-[9px] rounded-[3px]" />
						{t("icons.anatomyPrimary")}
						<span className="bg-indigo size-[9px] rounded-[3px]" />
						{t("icons.anatomySecondary")}
					</fieldset>
				) : null}
			</div>
		</div>
	);
}
