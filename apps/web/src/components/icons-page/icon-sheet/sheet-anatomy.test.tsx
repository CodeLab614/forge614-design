import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	callback: vi.fn((callback: (...args: never[]) => unknown) => callback),
	effect: vi.fn(),
	state: false,
	stateIndex: 0,
	grid: null as {
		dataset: Record<string, string>;
		querySelector: ReturnType<typeof vi.fn>;
	} | null,
	setState: vi.fn((next: boolean | ((value: boolean) => boolean)) => {
		mocks.state = typeof next === "function" ? next(mocks.state) : next;
	}),
	useAnatomyMotion: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
	...(await importOriginal<typeof React>()),
	useCallback: mocks.callback,
	useEffect: mocks.effect,
	useState: (initial: unknown) => {
		const index = mocks.stateIndex++;
		return index === 0
			? [mocks.state, mocks.setState]
			: index === 1
				? [mocks.grid, vi.fn()]
				: [initial, vi.fn()];
	},
}));
vi.mock("@forge614-design/i18n/react", () => ({
	useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("./hooks/use-anatomy-motion", () => ({
	useAnatomyMotion: mocks.useAnatomyMotion,
}));

import { isValidElement, type ReactNode } from "react";
import { SheetAnatomy } from "./sheet-anatomy";

type InspectElement = React.ReactElement<
	Record<string, unknown> & { children?: ReactNode }
>;

function TestIcon() {
	return null;
}

function render(
	brand: boolean,
	onSvg = vi.fn(),
	name = brand ? "Bun" : "ArrowLeft",
	variant = brand ? "Mono" : "Fill",
	reducedMotion = false,
) {
	mocks.stateIndex = 0;
	const result = SheetAnatomy({
		name,
		variant: variant as never,
		brand,
		resolveIcon: () => TestIcon as never,
		reducedMotion,
		onSvg,
		onStage: () => {},
	});
	return result;
}

function findElements(
	node: ReactNode,
	predicate: (element: InspectElement) => boolean,
): InspectElement[] {
	if (Array.isArray(node))
		return node.flatMap((child) => findElements(child, predicate));
	if (!isValidElement(node)) return [];
	const element = node as InspectElement;
	return [
		...(predicate(element) ? [element] : []),
		...findElements(element.props.children, predicate),
	];
}

describe("SheetAnatomy", () => {
	beforeEach(() => {
		mocks.effect.mockImplementation((callback: () => unknown) => callback());
	});

	afterEach(() => {
		mocks.state = false;
		mocks.grid = null;
		vi.clearAllMocks();
	});

	it("omits the anatomy switch and guides for brands and resets active anatomy", () => {
		mocks.state = true;
		const tree = render(true);
		const switches = findElements(
			tree,
			(element) => element.props.role === "switch",
		);

		expect(switches).toHaveLength(0);
		expect(
			findElements(tree, (element) => "data-pixel" in element.props),
		).toHaveLength(0);
		expect(mocks.useAnatomyMotion).toHaveBeenLastCalledWith(
			expect.objectContaining({ enabled: false }),
		);
		expect(mocks.setState).toHaveBeenCalledWith(false);
	});

	it("toggles the accessible switch and anchors its knob within the track", () => {
		const initialTree = render(false);
		const initialSwitch = findElements(
			initialTree,
			(element) => element.props.role === "switch",
		)[0];

		expect(initialSwitch?.props["aria-checked"]).toBe(false);
		const onClick = initialSwitch?.props.onClick as (() => void) | undefined;
		onClick?.();
		mocks.stateIndex = 0;
		const enabledTree = render(false);
		const enabledSwitch = findElements(
			enabledTree,
			(element) => element.props.role === "switch",
		)[0];

		expect(enabledSwitch?.props["aria-checked"]).toBe(true);
		expect(enabledSwitch?.props.className).toContain("focus-visible:outline-2");
		const knob = findElements(enabledTree, (element) =>
			String(element.props.className).includes("left-[3px]"),
		)[0];
		expect(knob?.props.className).toContain("translate-x-3");
		const guides = findElements(
			enabledTree,
			(element) => element.type === "circle" || element.type === "rect",
		);
		expect(guides).toHaveLength(2);
		expect(guides.every((guide) => !("strokeDasharray" in guide.props))).toBe(
			true,
		);
		expect(
			guides.every(
				(guide) => guide.props.vectorEffect === "non-scaling-stroke",
			),
		).toBe(true);
	});

	it("keeps the 96px icon hidden across icon and variant remounts", () => {
		mocks.state = true;
		for (const [name, variant] of [
			["ArrowLeft", "Outline"],
			["ArrowRight", "Fill"],
		]) {
			const tree = render(false, vi.fn(), name, variant);
			const baseIcon = findElements(
				tree,
				(element) => element.type === TestIcon && element.props.size === 96,
			)[0];
			const anatomy = findElements(
				tree,
				(element) => element.props["data-anatomy-layer"] === "grid",
			)[0];

			expect(baseIcon?.props.style).toMatchObject({ opacity: 0 });
			expect(anatomy?.props.style).toMatchObject({ opacity: 1 });
		}
	});

	it("shows the 96px icon and hides the anatomy layer when disabled", () => {
		const tree = render(false);
		const baseIcon = findElements(
			tree,
			(element) => element.type === TestIcon && element.props.size === 96,
		)[0];
		const anatomy = findElements(
			tree,
			(element) => element.props["data-anatomy-layer"] === "grid",
		)[0];

		expect(baseIcon?.props.style).toMatchObject({ opacity: 1 });
		expect(anatomy?.props.style).toMatchObject({ opacity: 0 });
	});

	it("uses the final layer visibility directly when reduced motion is enabled", () => {
		mocks.state = true;
		const tree = render(false, vi.fn(), "ArrowLeft", "Fill", true);
		const baseIcon = findElements(
			tree,
			(element) => element.type === TestIcon && element.props.size === 96,
		)[0];
		const anatomy = findElements(
			tree,
			(element) => element.props["data-anatomy-layer"] === "grid",
		)[0];

		expect(baseIcon?.props.style).toMatchObject({ opacity: 0 });
		expect(anatomy?.props.style).toMatchObject({ opacity: 1 });
	});

	it.each([false, true])(
		"copies only the real icon when anatomy is %s",
		(enabled) => {
			mocks.state = enabled;
			const svg = {} as SVGSVGElement;
			const querySelector = vi.fn(() => svg);
			mocks.grid = { dataset: {}, querySelector };
			const onSvg = vi.fn();

			render(false, onSvg);

			expect(querySelector).toHaveBeenCalledWith("[data-copyable-icon]");
			expect(onSvg).toHaveBeenCalledWith(svg);
			const icon = findElements(
				render(false, onSvg),
				(element) => element.props["data-copyable-icon"] === "",
			)[0];
			expect(icon?.props.ref).toBe(onSvg);
		},
	);
});
