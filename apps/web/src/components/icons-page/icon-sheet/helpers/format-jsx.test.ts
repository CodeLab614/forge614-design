import { describe, expect, it } from "vitest";
import { formatJsx } from "./format-jsx";

describe("formatJsx", () => {
	it("formats JSX without explicit colors", () => {
		expect(formatJsx({ name: "Users", variant: "Fill", size: 28 })).toBe(
			'<UsersFill size={28} label="Users" />',
		);
	});

	it("includes both colors for DuoTone variants", () => {
		expect(
			formatJsx({
				name: "Users",
				variant: "DuoTone",
				size: 28,
				primary: "#112233",
				secondary: "#aabbcc",
			}),
		).toBe(
			'<UsersDuoTone size={28} color="#112233" secondaryColor="#aabbcc" label="Users" />',
		);
	});

	it("omits the secondary color for Fill", () => {
		expect(
			formatJsx({
				name: "Users",
				variant: "Fill",
				size: 28,
				secondary: "#aabbcc",
			}),
		).toBe('<UsersFill size={28} label="Users" />');
	});
});
