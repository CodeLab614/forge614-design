"use client";

import { useI18n } from "@forge614-design/i18n/react";
import type { IconVariant } from "@forge614-design/icons";
import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import type { CSSProperties } from "react";
import { useCallback, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "../../hooks/use-reduced-motion";
import { SPECIMEN_PANEL_CLASS } from "./constants";
import { lookupWebIcon } from "./helpers/icon-lookup";
import { specimenOrder } from "./helpers/specimen-order";
import { useSpecimenMotion } from "./hooks/use-specimen-motion";
import type { IconResolver } from "./icon-tile";

export function IconSpecimen({
	catalog,
	resolveIcon = lookupWebIcon,
	primary,
	secondary,
	onOpen,
}: {
	readonly catalog: readonly IconCatalogEntry[];
	readonly resolveIcon?: IconResolver;
	readonly primary?: string;
	readonly secondary?: string;
	readonly onOpen: (slug: string) => void;
}) {
	const { t } = useI18n();
	const reduced = useReducedMotion();
	const order = useMemo(() => specimenOrder(catalog), [catalog]);
	const [cycle, setCycle] = useState(0);
	const panelRef = useRef<HTMLButtonElement>(null);
	const shownIndex = reduced ? 0 : cycle % Math.max(order.length, 1);
	const current = order[shownIndex] ?? order[0];
	const activeVariant: IconVariant | undefined = current
		? reduced
			? (current.filledVariant ?? current.drawVariant)
			: (current.drawVariant ?? current.filledVariant)
		: undefined;
	const DrawIcon = current?.drawVariant
		? resolveIcon(current.entry.name, current.drawVariant)
		: undefined;
	const FilledIcon = current?.filledVariant
		? resolveIcon(current.entry.name, current.filledVariant)
		: undefined;
	const StaticIcon =
		activeVariant && current
			? resolveIcon(current.entry.name, activeVariant)
			: undefined;
	const advance = useCallback(() => setCycle((previous) => previous + 1), []);

	const motionHandlers = useSpecimenMotion(
		panelRef,
		Boolean(DrawIcon && current?.drawVariant === "Outline"),
		Boolean(FilledIcon && current?.filledVariant === "DuoTone"),
		advance,
		Boolean(current && !current.static),
		cycle,
	);

	if (!current) return null;

	return (
		<button
			ref={panelRef}
			type="button"
			aria-label={t("icons.specimen.open", { name: current.entry.name })}
			onClick={() => onOpen(current.entry.slug)}
			onPointerEnter={motionHandlers.onPointerEnter}
			onPointerLeave={motionHandlers.onPointerLeave}
			onFocus={(event) =>
				motionHandlers.onFocus(event.currentTarget.matches(":focus-visible"))
			}
			onBlur={motionHandlers.onBlur}
			style={
				{
					color: primary ?? "var(--fg)",
					"--icon-primary": primary ?? "var(--fg)",
					"--icon-secondary":
						secondary ?? "color-mix(in srgb, var(--fg) 38%, transparent)",
				} as CSSProperties
			}
			className={`${SPECIMEN_PANEL_CLASS} focus-visible:outline-indigo grid h-[300px] w-full place-items-center text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2`}
		>
			<span className="relative mt-[-26px] size-[150px]">
				{reduced ? (
					<span
						data-specimen-filled=""
						className="absolute inset-0 grid place-items-center"
					>
						{StaticIcon ? <StaticIcon size={150} aria-hidden="true" /> : null}
					</span>
				) : (
					<>
						{DrawIcon ? (
							<span
								data-specimen-draw=""
								className="absolute inset-0 grid place-items-center"
							>
								<DrawIcon size={150} aria-hidden="true" />
							</span>
						) : null}
						{FilledIcon ? (
							<span
								data-specimen-filled=""
								className="absolute inset-0 grid place-items-center"
							>
								<FilledIcon size={150} aria-hidden="true" />
							</span>
						) : null}
						{!DrawIcon && !FilledIcon && StaticIcon ? (
							<span className="absolute inset-0 grid place-items-center">
								<StaticIcon size={150} aria-hidden="true" />
							</span>
						) : null}
					</>
				)}
			</span>
			<span className="absolute right-[22px] bottom-[18px] left-[22px] flex items-baseline justify-between">
				<strong
					data-specimen-name=""
					className="text-[18px] font-medium tracking-[-0.03em]"
				>
					{current.entry.name}
				</strong>
				<span aria-hidden="true" className="text-dim font-mono text-[12px]">
					{t("icons.specimen.counter", {
						current: shownIndex + 1,
						total: order.length,
					})}
				</span>
			</span>
		</button>
	);
}
