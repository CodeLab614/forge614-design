import { describe, expect, it } from "vitest";
import { sheetKeyAction } from "./sheet-key-action";

describe("sheetKeyAction", () => {
	it("maps arrow keys to navigation", () => {
		expect(sheetKeyAction("ArrowLeft", { tagName: "DIV" })).toBe("prev");
		expect(sheetKeyAction("ArrowRight", { tagName: "DIV" })).toBe("next");
	});

	it("ignores editable fields and other keys", () => {
		for (const tagName of ["INPUT", "TEXTAREA", "SELECT"])
			expect(sheetKeyAction("ArrowRight", { tagName })).toBeNull();
		expect(
			sheetKeyAction("ArrowLeft", { tagName: "DIV", isContentEditable: true }),
		).toBeNull();
		expect(sheetKeyAction("Escape", { tagName: "DIV" })).toBeNull();
	});

	it("ignores modified arrows and arrows inside composite controls", () => {
		for (const modifier of [
			"altKey",
			"ctrlKey",
			"metaKey",
			"shiftKey",
		] as const)
			expect(
				sheetKeyAction(
					"ArrowRight",
					{ tagName: "DIV" },
					{
						altKey: modifier === "altKey",
						ctrlKey: modifier === "ctrlKey",
						metaKey: modifier === "metaKey",
						shiftKey: modifier === "shiftKey",
					},
				),
			).toBeNull();
		for (const role of ["group", "radiogroup", "tablist", "slider"])
			expect(
				sheetKeyAction("ArrowLeft", {
					tagName: "BUTTON",
					closest: (selector: string) =>
						selector === `[role="${role}"]` ? ({} as Element) : null,
				}),
			).toBeNull();
	});
});
