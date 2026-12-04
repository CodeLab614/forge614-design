import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Segmented } from "../segmented";
import { SegmentedItem } from "./segmented-item";

vi.mock("gsap", () => ({ gsap: {}, default: {} }));

/** Renders a three-option selector to static markup. */
function render(display?: "reveal" | "full") {
	return renderToStaticMarkup(
		<Segmented aria-label="Theme" defaultValue="dark" display={display}>
			<SegmentedItem value="light" aria-label="Light">
				Light
			</SegmentedItem>
			<SegmentedItem value="dark" aria-label="Dark">
				Dark
			</SegmentedItem>
			<SegmentedItem value="system" aria-label="System">
				System
			</SegmentedItem>
		</Segmented>,
	);
}

/** Returns the opening tags of every option. */
function items(html: string) {
	return html.match(/<button[^>]*>/g) ?? [];
}

describe("SegmentedItem", () => {
	it("marks only the chosen option as selected", () => {
		const selected = items(render()).filter((tag) =>
			tag.includes("data-segmented-selected"),
		);
		expect(selected).toHaveLength(1);
		expect(selected[0]).toContain("data-segmented-item");
		expect(render()).toMatch(/data-segmented-selected=""[^>]*>.*?Dark<\/span>/);
	});

	it("uses pressed button semantics", () => {
		const [light, dark] = items(render());
		expect(dark).toContain('aria-pressed="true"');
		expect(light).not.toContain('aria-pressed="true"');
		expect(dark).toContain('aria-label="Dark"');
	});

	it("gives options a visible solid focus outline", () => {
		const [light] = items(render());
		expect(light).toContain("focus-visible:outline-solid");
	});

	it("hides the names of the unchosen options visually with reveal", () => {
		const html = render("reveal");
		expect(html).toMatch(/class="[^"]*sr-only[^"]*"[^>]*>Light</);
		expect(html).not.toMatch(/class="[^"]*sr-only[^"]*"[^>]*>Dark</);
	});

	it("shows every name with full", () => {
		expect(render("full")).not.toContain("sr-only");
	});
});
