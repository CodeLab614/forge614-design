import { readLock } from "../lock";
import { installRegistryItem } from "./install";

export async function addComponent(
	cwd: string,
	slug: string,
	options: {
		registry?: string;
		resolveConflict?: (
			file: string,
		) => "overwrite" | "abort" | Promise<"overwrite" | "abort">;
		installPackages?: (packages: string[]) => void | Promise<void>;
	} = {},
): Promise<void> {
	const lock = await readLock(cwd);
	if (!lock) throw new Error("No theme is installed. Run init first.");
	let componentSlug = slug;
	if (componentSlug.startsWith("component/")) {
		const [, theme, ...rest] = componentSlug.split("/");
		if (theme !== lock.theme)
			throw new Error(
				`Theme "${lock.theme}" is installed. Components from theme "${theme}" cannot be added.`,
			);
		componentSlug = rest.join("/");
	}
	if (componentSlug.includes("/"))
		throw new Error(
			`Use a component slug from the installed theme "${lock.theme}".`,
		);
	await installRegistryItem({
		cwd,
		itemName: `component/${lock.theme}/${componentSlug}`,
		registry: options.registry ?? lock.registryUrl,
		resolveConflict: options.resolveConflict,
		installPackages: options.installPackages,
	});
}
