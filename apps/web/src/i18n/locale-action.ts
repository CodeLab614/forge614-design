"use server";

import { isLocale } from "@forge614-design/i18n";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, LOCALE_COOKIE_OPTIONS } from "./locale";

export async function setLocaleAction(locale: string): Promise<void> {
	if (!isLocale(locale)) return;
	(await cookies()).set(LOCALE_COOKIE, locale, LOCALE_COOKIE_OPTIONS);
	revalidatePath("/", "layout");
}
