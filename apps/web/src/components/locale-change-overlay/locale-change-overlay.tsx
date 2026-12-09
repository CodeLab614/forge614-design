"use client";

import type { Locale } from "@forge614-design/i18n";
import { useI18n } from "@forge614-design/i18n/react";
import { useEffect, useRef, useState } from "react";
import { useLocaleOverlayMotion } from "./hooks/use-locale-overlay-motion";

export function LocaleChangeOverlay({
	pendingLocale,
}: {
	readonly pendingLocale: Locale | null;
}) {
	const { t } = useI18n();
	const rootRef = useRef<HTMLDivElement>(null);
	const cardRef = useRef<HTMLDivElement>(null);
	const spinnerRef = useRef<SVGSVGElement>(null);
	const [frozenMessage, setFrozenMessage] = useState<{
		readonly locale: Locale;
		readonly message: string;
	} | null>(null);

	const active = pendingLocale !== null;
	const visible = useLocaleOverlayMotion(rootRef, active, {
		card: cardRef,
		spinner: spinnerRef,
	});
	useEffect(() => {
		if (pendingLocale !== null) {
			setFrozenMessage((current) =>
				current?.locale === pendingLocale
					? current
					: {
							locale: pendingLocale,
							message: t("language.changing", {
								language: t(`language.names.${pendingLocale}`),
							}),
						},
			);
		} else if (!visible) {
			setFrozenMessage(null);
		}
	}, [pendingLocale, t, visible]);
	const message =
		visible && pendingLocale !== null && frozenMessage?.locale !== pendingLocale
			? t("language.changing", {
					language: t(`language.names.${pendingLocale}`),
				})
			: visible
				? (frozenMessage?.message ?? "")
				: "";

	return (
		<div
			ref={rootRef}
			aria-hidden={!visible}
			className={`fixed inset-0 z-[60] flex items-center justify-center bg-[color-mix(in_srgb,var(--ink)_55%,transparent)] backdrop-blur-[6px] ${visible ? "pointer-events-auto visible" : "pointer-events-none invisible"}`}
			data-state={visible ? "open" : "closed"}
			data-locale-overlay-veil
		>
			<div
				ref={cardRef}
				role="status"
				aria-live="polite"
				className="bg-raised flex items-center gap-3 rounded-[22px] px-[22px] py-[18px]"
			>
				<svg
					ref={spinnerRef}
					aria-hidden="true"
					className="size-[18px] shrink-0"
					viewBox="0 0 18 18"
					fill="none"
				>
					<circle cx="9" cy="9" r="7" stroke="var(--soft)" strokeWidth="2" />
					<circle
						cx="9"
						cy="9"
						r="7"
						stroke="var(--indigo)"
						strokeWidth="2"
						strokeLinecap="round"
						strokeDasharray="11 33"
						transform="rotate(-90 9 9)"
					/>
				</svg>
				<span className="text-fg text-[14px] font-medium">{message}</span>
			</div>
		</div>
	);
}
