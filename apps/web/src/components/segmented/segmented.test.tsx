import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Segmented } from "./segmented";
import { SegmentedItem } from "./subcomponents/segmented-item";

vi.mock("gsap", () => ({
	gsap: { set: vi.fn(), context: vi.fn() },
	default: {},
}));

function render(value: string) {
	return renderToStaticMarkup(
		<Segmented aria-label="Theme selector" value={value}>
			<SegmentedItem value="light" aria-label="Light">
				Light
			</SegmentedItem>
			<SegmentedItem value="dark" aria-label="Dark">
				Dark
			</SegmentedItem>
		</Segmented>,
	);
}

describe("Segmented", () => {
	it("marks only the matching option as pressed", () => {
		const html = render("dark");
		const options = html.match(/<button[^>]*>/g) ?? [];

		expect(options).toHaveLength(2);
		expect(
			options.filter((option) => option.includes('aria-pressed="true"')),
		).toHaveLength(1);
		expect(options[1]).toContain('aria-pressed="true"');
	});

	it("leaves every option unpressed when value matches none", () => {
		const options = render("").match(/<button[^>]*>/g) ?? [];

		expect(options).toHaveLength(2);
		expect(
			options.every((option) => !option.includes('aria-pressed="true"')),
		).toBe(true);
	});

	it("uses the provided accessible name for the group", () => {
		expect(render("dark")).toContain('aria-label="Theme selector"');
	});
});
