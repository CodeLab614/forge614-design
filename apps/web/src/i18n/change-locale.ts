import type { Locale } from "@forge614-design/i18n";

export async function changeLocale(
	next: Locale,
	deps: {
		action: (locale: string) => Promise<void>;
		onError: () => void;
	},
): Promise<void> {
	try {
		await deps.action(next);
	} catch {
		deps.onError();
	}
}
