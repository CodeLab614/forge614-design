export const INSTALL_COMMAND =
	"bunx --bun shadcn@latest add @forge614-design/icon/users";
export const COPIED_RESET_MS = 1600;

export const HOME_MOTION = {
	defaults: { ease: "power3.out", clearProps: "opacity,transform" },
	header: { y: -8, opacity: 0, duration: 0.35 },
	headline: { yPercent: 114, duration: 0.73, stagger: 0.115 },
	copy: { y: 12, opacity: 0, duration: 0.48, stagger: 0.085 },
	positions: { header: 0, headline: 0, copy: 0.27 },
} as const;
