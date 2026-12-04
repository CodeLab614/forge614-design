import { describe, expect, it } from "vitest";
import { LOCALE_OVERLAY_MOTION } from "./constants";

describe("LOCALE_OVERLAY_MOTION", () => {
	it("matches the approved overlay timings and properties", () => {
		expect(LOCALE_OVERLAY_MOTION).toEqual({
			veilIn: { opacity: 1, duration: 0.2, ease: "power2.out" },
			veilOut: { opacity: 0, duration: 0.3, ease: "power2.inOut" },
			cardIn: {
				from: { y: 8, scale: 0.98, opacity: 0 },
				to: {
					y: 0,
					scale: 1,
					opacity: 1,
					duration: 0.32,
					ease: "power3.out",
					delay: 0.05,
				},
			},
			spinner: {
				rotation: 360,
				duration: 0.9,
				ease: "none",
				repeat: -1,
				transformOrigin: "50% 50%",
			},
			minVisibleMs: 450,
		});
	});
});
