export const SHEET_MOTION = {
	openPanel: { x: 0, duration: 0.55, ease: "power3.out" },
	closePanel: { x: "110%", duration: 0.4, ease: "power3.in" },
	openScrim: { opacity: 1, duration: 0.3 },
	closeScrim: { opacity: 0, duration: 0.3 },
	dockOut: { y: 140, duration: 0.35, ease: "power3.in", overwrite: "auto" },
	dockIn: {
		y: 0,
		duration: 0.45,
		ease: "power3.out",
		delay: 0.1,
		overwrite: "auto",
	},
	content: {
		y: 14,
		opacity: 0,
		duration: 0.4,
		stagger: 0.04,
		ease: "power3.out",
	},
	stage: {
		scale: 0.6,
		opacity: 0,
		rotate: -10,
		duration: 0.6,
		ease: "back.out(1.8)",
	},
	changeStage: {
		scale: 0.7,
		opacity: 0,
		rotate: -8,
		duration: 0.5,
		ease: "back.out(1.8)",
	},
	stageInAt: 0.18,
	contentInAt: 0.12,
} as const;

export const USAGE_IMPORT_BASE = "@/components/icons";
