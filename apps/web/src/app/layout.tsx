import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";

import "../index.css";
import { PageTransitionProvider } from "@/components/page-transitions";
import Providers from "@/components/providers";
import { THEME_SCRIPT } from "@/components/theme-script";
import { AppI18nProvider } from "@/i18n/i18n-provider";
import { getLocale, getServerTranslator } from "@/i18n/locale";

const geistSans = Geist({
	variable: "--font-geist-sans",
	subsets: ["latin"],
});

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
	const t = await getServerTranslator();
	return { title: t("app.name"), description: t("app.description") };
}

export default async function RootLayout({
	children,
}: Readonly<{
	children: ReactNode;
}>) {
	const locale = await getLocale();

	return (
		<html lang={locale} suppressHydrationWarning>
			<head>
				<script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
			</head>
			<body
				className={`${geistSans.variable} ${geistMono.variable} antialiased`}
			>
				<AppI18nProvider locale={locale}>
					<PageTransitionProvider>
						<Providers>{children}</Providers>
					</PageTransitionProvider>
				</AppI18nProvider>
			</body>
		</html>
	);
}
