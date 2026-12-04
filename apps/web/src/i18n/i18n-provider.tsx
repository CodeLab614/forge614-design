"use client";

import type { Locale } from "@forge614-design/i18n";
import { I18nProvider } from "@forge614-design/i18n/react";
import type { ReactNode } from "react";
import { useTransition } from "react";
import { setLocaleAction } from "./locale-action";

export function AppI18nProvider({
	locale,
	children,
}: {
	readonly locale: Locale;
	readonly children: ReactNode;
}) {
	const [isPending, startTransition] = useTransition();

	return (
		<I18nProvider
			locale={locale}
			localeChangePending={isPending}
			onLocaleChange={(next) => startTransition(() => setLocaleAction(next))}
		>
			{children}
		</I18nProvider>
	);
}
