"use client";

import type { Locale } from "@forge614-design/i18n";
import { getTranslator } from "@forge614-design/i18n";
import { I18nProvider } from "@forge614-design/i18n/react";
import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { LocaleChangeOverlay } from "@/components/locale-change-overlay";
import { changeLocale } from "./change-locale";
import { setLocaleAction } from "./locale-action";
import { scheduleLocaleChangeTimeout } from "./locale-change-timeout";
import { nextPendingLocale } from "./next-pending-locale";

export function AppI18nProvider({
	locale,
	children,
}: {
	readonly locale: Locale;
	readonly children: ReactNode;
}) {
	const [isPending, startTransition] = useTransition();
	const [pendingLocale, setPendingLocale] = useState<Locale | null>(null);
	const wasPendingRef = useRef(isPending);
	useEffect(() => {
		if (pendingLocale === locale) {
			setPendingLocale((current) =>
				nextPendingLocale(current, { type: "rendered", locale }),
			);
		}
	}, [locale, pendingLocale]);
	useEffect(() => {
		const wasPending = wasPendingRef.current;
		wasPendingRef.current = isPending;
		if (wasPending && !isPending && pendingLocale !== null) {
			const next = nextPendingLocale(pendingLocale, {
				type: "settled",
				locale,
			});
			if (next === null && pendingLocale !== locale) {
				setPendingLocale(null);
				toast.error(getTranslator(locale)("errors.generic"));
			}
		}
	}, [isPending, locale, pendingLocale]);
	useEffect(() => {
		if (pendingLocale === null) return undefined;
		return scheduleLocaleChangeTimeout(() => {
			setPendingLocale((current) =>
				nextPendingLocale(current, { type: "failed" }),
			);
			toast.error(getTranslator(locale)("errors.generic"));
		});
	}, [locale, pendingLocale]);
	const onLocaleChange = useCallback(
		(next: Locale) => {
			setPendingLocale((current) =>
				nextPendingLocale(current, { type: "request", locale: next }),
			);
			startTransition(async () => {
				await changeLocale(next, {
					action: setLocaleAction,
					onError: () => {
						toast.error(getTranslator(locale)("errors.generic"));
						setPendingLocale((current) =>
							nextPendingLocale(current, { type: "failed" }),
						);
					},
				});
			});
		},
		[locale],
	);

	return (
		<I18nProvider
			locale={locale}
			localeChangePending={isPending}
			onLocaleChange={onLocaleChange}
		>
			{children}
			<LocaleChangeOverlay pendingLocale={pendingLocale} />
		</I18nProvider>
	);
}
