import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const mockUseStoredChoice = vi.hoisted(() => vi.fn());

vi.mock("./hooks/use-stored-choice", () => ({
	useStoredChoice: mockUseStoredChoice,
}));

import { I18nProvider } from "@forge614-design/i18n/react";
import { SheetInstall } from "./sheet-install";

describe("SheetInstall", () => {
	it("renders the install command when its registry item is published", () => {
		mockUseStoredChoice.mockImplementation((key: string) =>
			key === "platform" ? ["web", vi.fn()] : ["bun", vi.fn()],
		);

		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<SheetInstall
					slug="users"
					variant="Fill"
					publishedItems={["icon/users-fill"]}
				/>
			</I18nProvider>,
		);
		expect(html).toContain(
			"bunx --bun shadcn@latest add @forge614-design/icon/users-fill",
		);
		expect(
			html.match(/aria-label="Copy the installation command"/g),
		).toHaveLength(2);
		expect(html).toContain("Same icon, built for your platform.");
	});

	it("shows the upcoming message instead of an unavailable command", () => {
		mockUseStoredChoice.mockImplementation((key: string) =>
			key === "platform" ? ["web", vi.fn()] : ["bun", vi.fn()],
		);

		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<SheetInstall slug="users" variant="Fill" publishedItems={[]} />
			</I18nProvider>,
		);
		expect(html).toContain("Coming in the next release");
		expect(html).not.toContain("shadcn@latest add");
		expect(html).not.toContain("Copy the installation command");
	});

	it("shows the setup snippet when the selected item is published", () => {
		mockUseStoredChoice.mockImplementation((key: string) =>
			key === "platform" ? ["web", vi.fn()] : ["bun", vi.fn()],
		);

		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<SheetInstall
					slug="users"
					variant="Fill"
					publishedItems={["icon/users-fill"]}
				/>
			</I18nProvider>,
		);

		expect(html).toContain(
			"First time? Connect the registry in your components.json:",
		);
		expect(html.replaceAll("&quot;", '"')).toContain(
			'"@forge614-design": "http://localhost:3001/r/{name}.json"',
		);
	});
});
