import { describe, expect, test } from "vitest";
import * as config from "./constants";

describe("components/segmented", () => {
	test("measures and motion match the mockups", () => {
		expect(config.SEGMENTED_COLLAPSED_WIDTH).toBe(40);
		expect(config.SEGMENTED_PADDING).toBe(4);
		expect(config.SEGMENTED_MOTION).toEqual({
			indicator: { duration: 0.45, ease: "power3.out" },
			fade: { duration: 0.2, ease: "power2.out" },
			label: { duration: 0.35, delay: 0.08, ease: "power2.out" },
			icon: {
				duration: 0.5,
				ease: "back.out(2)",
				from: { rotate: -60, scale: 0.7 },
			},
		});
	});
});
