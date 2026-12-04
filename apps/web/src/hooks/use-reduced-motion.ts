import * as React from "react";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
	const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
	mediaQuery.addEventListener("change", onChange);
	return () => mediaQuery.removeEventListener("change", onChange);
}

/** Tracks the system reduced-motion preference; server rendering defaults to motion enabled. */
export function useReducedMotion(): boolean {
	return React.useSyncExternalStore(
		subscribe,
		() => window.matchMedia(REDUCED_MOTION_QUERY).matches,
		() => false,
	);
}
