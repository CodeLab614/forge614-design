"use client";

import { Menu } from "@base-ui/react/menu";
import {
	type Locale,
	SUPPORTED_LOCALES,
	type Translator,
} from "@forge614-design/i18n";
import { useI18n } from "@forge614-design/i18n/react";
import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";

export function getLanguageOptions(locale: Locale, t: Translator) {
	return SUPPORTED_LOCALES.map((code) => ({
		code,
		label: t(`language.names.${code}`),
		checked: code === locale,
	}));
}

export function requestLocaleChange(
	localeChangePending: boolean,
	setLocale: (locale: Locale) => void,
	nextLocale: Locale,
	locale: Locale,
) {
	if (!localeChangePending && nextLocale !== locale) setLocale(nextLocale);
}

export function LanguageSwitcher() {
	const { locale, localeChangePending, setLocale, t } = useI18n();
	const languageOptions = getLanguageOptions(locale, t);
	const [open, setOpen] = useState(false);

	useEffect(() => {
		if (localeChangePending) setOpen(false);
	}, [localeChangePending]);

	return (
		<Menu.Root
			open={open && !localeChangePending}
			onOpenChange={(nextOpen) => {
				if (!localeChangePending) setOpen(nextOpen);
			}}
		>
			<Menu.Trigger
				aria-label={t("language.toggle")}
				aria-disabled={localeChangePending ? "true" : undefined}
				aria-busy={localeChangePending ? "true" : undefined}
				className="bg-raised text-quiet hover:text-fg focus-visible:outline-indigo inline-flex h-10 items-center justify-center gap-1 rounded-[11px] px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
			>
				{locale.toUpperCase()}
				<ChevronDown aria-hidden="true" className="size-3.5" />
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner
					align="end"
					className="z-50 outline-none"
					side="bottom"
					sideOffset={8}
				>
					<Menu.Popup className="bg-raised min-w-[160px] rounded-[14px] p-1 opacity-100 transition-[opacity,transform] duration-150 data-[ending-style]:-translate-y-1 data-[ending-style]:opacity-0 data-[starting-style]:-translate-y-1 data-[starting-style]:opacity-0 motion-reduce:translate-y-0 motion-reduce:transition-none motion-reduce:data-[ending-style]:translate-y-0 motion-reduce:data-[starting-style]:translate-y-0">
						<Menu.RadioGroup
							value={locale}
							onValueChange={(nextLocale: Locale) =>
								requestLocaleChange(
									localeChangePending,
									setLocale,
									nextLocale,
									locale,
								)
							}
						>
							{languageOptions.map(({ code, label }) => (
								<Menu.RadioItem
									key={code}
									closeOnClick
									value={code}
									className="text-quiet data-[checked]:text-fg data-[highlighted]:bg-soft data-[highlighted]:text-fg flex h-9 cursor-default items-center justify-between rounded-[10px] px-2.5 text-[13.5px] outline-none select-none"
								>
									{label}
									<Menu.RadioItemIndicator className="bg-indigo size-1.5 rounded-full" />
								</Menu.RadioItem>
							))}
						</Menu.RadioGroup>
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
