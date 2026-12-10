"use client";

import { Toaster } from "@forge614-design/ui/components/sonner";

import { ThemeProvider, useTheme } from "./theme-provider";

export default function Providers({ children }: { children: React.ReactNode }) {
	return (
		<ThemeProvider>
			{children}
			<ThemedToaster />
		</ThemeProvider>
	);
}

function ThemedToaster() {
	const { theme } = useTheme();
	return <Toaster theme={theme} />;
}
