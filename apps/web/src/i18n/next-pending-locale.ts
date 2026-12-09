import type { Locale } from "@forge614-design/i18n";

type PendingLocaleEvent =
	| { readonly type: "request"; readonly locale: Locale }
	| { readonly type: "failed" }
	| { readonly type: "rendered"; readonly locale: Locale }
	| { readonly type: "settled"; readonly locale: Locale };

export function nextPendingLocale(
	state: Locale | null,
	event: PendingLocaleEvent,
): Locale | null {
	if (event.type === "request") return event.locale;
	if (event.type === "failed") return null;
	if (event.type === "settled") {
		return state !== null && state !== event.locale ? null : state;
	}
	return state === event.locale ? null : state;
}
