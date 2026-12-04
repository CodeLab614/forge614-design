import { beforeEach, describe, expect, it, vi } from "vitest";

const { cookieSet, revalidatePath, cookieGet } = vi.hoisted(() => ({
	cookieSet: vi.fn(),
	revalidatePath: vi.fn(),
	cookieGet: vi.fn(),
}));

vi.mock("next/headers", () => ({
	cookies: vi.fn(async () => ({
		get: cookieGet,
		set: cookieSet,
	})),
}));

vi.mock("next/cache", () => ({ revalidatePath }));

describe("locale adapter", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("resolves supported and unsupported cookie values", async () => {
		const { resolveLocale } = await import("./locale");

		expect(resolveLocale("en")).toBe("en");
		expect(resolveLocale(undefined)).toBe("es");
		expect(resolveLocale("")).toBe("es");
		expect(resolveLocale("fr")).toBe("es");
		expect(resolveLocale("ES")).toBe("es");
	});

	it("ignores unsupported locale actions", async () => {
		const { setLocaleAction } = await import("./locale-action");

		await setLocaleAction("fr");

		expect(cookieSet).not.toHaveBeenCalled();
		expect(revalidatePath).not.toHaveBeenCalled();
	});

	it("stores a supported locale and revalidates the layout", async () => {
		const { setLocaleAction } = await import("./locale-action");

		await setLocaleAction("en");

		expect(cookieSet).toHaveBeenCalledWith("locale", "en", {
			path: "/",
			maxAge: 31536000,
			sameSite: "lax",
			httpOnly: false,
		});
		expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
	});
});
