import { describe, expect, it } from "vitest";
import {
	ensureClaudeImport,
	hasClaudeImport,
	removeClaudeImport,
	removeManagedBlock,
	renderManagedBlock,
	upsertManagedBlock,
} from "./agents-md";

describe("managed agent instructions", () => {
	it("upsert into existing AGENTS.md leaves bytes outside the block identical", () => {
		const original = "# Existing\r\nkeep this\r\n";
		const result = upsertManagedBlock(
			original,
			renderManagedBlock("lienzo", "1.2.3"),
		);
		expect(result.startsWith(original)).toBe(true);
		expect(result).toContain("<!-- forge614-design:start -->\r\n");
	});

	it("renders the managed instruction block snapshot", () => {
		const block = renderManagedBlock("lienzo", "1.2.3");
		expect(block).toContain(
			'If no theme component covers the request, tell the user and ask before using a substitute, including native controls such as `type="date"` or `<select>`.',
		);
		expect(block).toContain(
			"Before creating interface, check the component catalog and use a matching theme component.",
		);
		expect(block).toMatchSnapshot();
	});

	it("CLAUDE.md gets @AGENTS.md once", () => {
		const once = ensureClaudeImport("# Claude\n");
		expect(ensureClaudeImport(once)).toBe(once);
		expect(once.match(/^@AGENTS\.md$/gm)).toHaveLength(1);
	});

	it("removes the managed block without changing surrounding bytes", () => {
		const original = "A\r\nB\r\n";
		const managed = upsertManagedBlock(
			original,
			renderManagedBlock("lienzo", "1.2.3"),
		);
		expect(removeManagedBlock(managed)).toBe(original);
	});

	it("ignores markers and imports inside fenced code and preserves text after the end marker", () => {
		const text = "```md\n<!-- forge614-design:start -->\n```\n# Body\n";
		const managed = upsertManagedBlock(
			text,
			renderManagedBlock("lienzo", "1.2.3"),
		);
		expect(managed).toContain("<!-- forge614-design:start -->\n```\n# Body");
		const suffix = managed.replace(
			"<!-- forge614-design:end -->",
			"<!-- forge614-design:end --> trailing",
		);
		expect(removeManagedBlock(suffix)).toContain(" trailing");
		expect(ensureClaudeImport("```md\n@AGENTS.md\n```\n")).toContain(
			"\n@AGENTS.md\n",
		);
		expect(ensureClaudeImport("@./AGENTS.md\n")).toBe("@./AGENTS.md\n");
	});

	it("recognizes both Claude import spellings outside fenced code", () => {
		expect(hasClaudeImport("@AGENTS.md\n")).toBe(true);
		expect(hasClaudeImport("@./AGENTS.md\n")).toBe(true);
		expect(hasClaudeImport("~~~md\n@AGENTS.md\n~~~\n")).toBe(false);
	});

	it("removes only the real Claude import and preserves fenced examples", () => {
		const text = "~~~md\n@AGENTS.md\n~~~\n@AGENTS.md\n# End\n";
		expect(removeClaudeImport(text)).toBe("~~~md\n@AGENTS.md\n~~~\n# End\n");
	});

	it("rejects duplicate managed blocks and incomplete start markers", () => {
		const block = renderManagedBlock("lienzo", "1.2.3");
		expect(() => upsertManagedBlock(`${block}\n${block}`, block)).toThrow(
			/duplicate/i,
		);
		expect(() =>
			upsertManagedBlock("<!-- forge614-design:start -->\n", block),
		).toThrow(/repair/i);
	});
});
