import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const mockUseStoredChoice = vi.hoisted(() => vi.fn());

vi.mock("./hooks/use-stored-choice", () => ({
	useStoredChoice: mockUseStoredChoice,
}));

import { I18nProvider } from "@forge614-design/i18n/react";
import { SheetInstall } from "./sheet-install";

describe("SheetInstall", () => {
	it("renders one React Native install command when that platform is remembered", () => {
		mockUseStoredChoice.mockImplementation((key: string) =>
			key === "platform" ? ["react-native", vi.fn()] : ["bun", vi.fn()],
		);

		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<SheetInstall slug="users" variant="Fill" />
			</I18nProvider>,
		);
		const section = html.match(/<section\b[^>]*>(.*?)<\/section>/)?.[1] ?? "";

		expect(
			section.match(
				/bunx --bun shadcn@latest add @forge614-design\/icon-native\/users-fill/g,
			),
		).toHaveLength(1);
		expect(section).not.toContain("@forge614-design/icon/");
		expect(
			section.match(/aria-label="Copy the installation command"/g),
		).toHaveLength(1);
		expect(section).toContain("Your choice is remembered for all icons.");
		expect(section).not.toContain("Copy the command for web and React Native");
	});
});
