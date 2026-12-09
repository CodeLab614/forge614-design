export const SEGMENTED_COLLAPSED_WIDTH = 40;
export const SEGMENTED_PADDING = 4;

export const SEGMENTED_MOTION = {
	indicator: { duration: 0.45, ease: "power3.out" },
	fade: { duration: 0.2, ease: "power2.out" },
	label: { duration: 0.35, delay: 0.08, ease: "power2.out" },
	icon: {
		duration: 0.5,
		ease: "back.out(2)",
		from: { rotate: -60, scale: 0.7 },
	},
} as const;
