export const ICONS_MOTION = {
	defaults: { ease: "power3.out", clearProps: "opacity,transform" },
	header: { y: -8, opacity: 0, duration: 0.35 },
	headline: { yPercent: 114, duration: 0.73 },
	lead: { y: 12, opacity: 0, duration: 0.48 },
	positions: { header: 0, headline: 0.05, lead: 0.27 },
} as const;

export const SPECIMEN_MOTION = {
	draw: {
		strokeDashoffset: 0,
		duration: 1.1,
		ease: "power2.inOut",
		stagger: 0.12,
	},
	fill: { fillOpacity: 1, duration: 0.3 },
	hideDraw: { opacity: 0, duration: 0.35, ease: "power2.out" },
	showFilled: { opacity: 1, scale: 1, duration: 0.5, ease: "back.out(1.8)" },
	name: { yPercent: 60, opacity: 0, duration: 0.4, ease: "power3.out" },
	fadeFilled: { opacity: 0, scale: 1.06, duration: 0.35, ease: "power2.in" },
	fillAt: "-=0.2",
	hideDrawAt: "+=0.15",
	showFilledAt: "<",
	nameAt: 0,
	fadeFilledAt: "+=1.4",
	fallbackLength: 60,
	strokeWidthFallback: "1.2",
	staticFilled: { opacity: 1, duration: 0 },
	fadeDraw: { opacity: 0, duration: 0.35, ease: "power2.in" },
	fadeDrawAt: "+=1.4",
	initialFilledScale: 0.92,
} as const;

export const SPECIMEN_PANEL_CLASS =
	"bg-surface relative isolate overflow-hidden rounded-[28px] after:absolute after:inset-0 after:-z-10 after:bg-[radial-gradient(45%_55%_at_50%_42%,var(--glow),transparent_70%)] before:absolute before:inset-0 before:-z-10 before:bg-[length:18px_18px] before:bg-[radial-gradient(circle,var(--dot)_1px,transparent_1.4px)] before:[mask-image:radial-gradient(65%_75%_at_50%_45%,#000_30%,transparent_85%)]";
