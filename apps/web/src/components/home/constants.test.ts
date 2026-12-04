import { describe, expect, it } from "vitest";
import { HOME_MOTION } from "./constants";

describe("HOME_MOTION", () => {
	it("matches the approved home entrance timings and properties", () => {
		expect(HOME_MOTION).toEqual({
			defaults: { ease: "power3.out", clearProps: "opacity,transform" },
			header: { y: -8, opacity: 0, duration: 0.35 },
			headline: { yPercent: 114, duration: 0.73, stagger: 0.115 },
			copy: { y: 12, opacity: 0, duration: 0.48, stagger: 0.085 },
			positions: { header: 0, headline: 0, copy: 0.27 },
		});
	});
});
