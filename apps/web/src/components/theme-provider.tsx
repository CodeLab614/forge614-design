"use client";

import {
	createContext,
	type ReactNode,
	useContext,
	useLayoutEffect,
	useMemo,
	useSyncExternalStore,
} from "react";
import {
	applyTheme,
	getResolvedTheme,
	getServerSystemTheme,
	getServerTheme,
	getSystemTheme,
	getTheme,
	type ResolvedTheme,
	setTheme,
	subscribeTheme,
	type Theme,
} from "./theme-store";

interface ThemeContextValue {
	theme: Theme;
	setTheme: (theme: Theme) => void;
	resolvedTheme: ResolvedTheme;
	systemTheme: ResolvedTheme;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
	const theme = useSyncExternalStore(subscribeTheme, getTheme, getServerTheme);
	const systemTheme = useSyncExternalStore(
		subscribeTheme,
		getSystemTheme,
		getServerSystemTheme,
	);

	useLayoutEffect(() => {
		applyTheme();
	}, []);

	const value = useMemo(
		() => ({
			theme,
			setTheme,
			resolvedTheme: getResolvedTheme(theme),
			systemTheme,
		}),
		[theme, systemTheme],
	);

	return (
		<ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
	);
}

export function useTheme(): ThemeContextValue {
	const theme = useContext(ThemeContext);
	if (!theme) throw new Error("useTheme must be used within a ThemeProvider");
	return theme;
}
