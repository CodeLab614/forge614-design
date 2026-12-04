import { Monitor, Moon, Sun } from "lucide-react";
import type { ComponentType, SVGProps } from "react";

export const GITHUB_URL = "https://github.com/CodeLab614/forge614-design";

export const THEME_OPTIONS = [
	{ value: "light", Icon: Sun },
	{ value: "dark", Icon: Moon },
	{ value: "system", Icon: Monitor },
] satisfies readonly {
	value: "light" | "dark" | "system";
	Icon: ComponentType<SVGProps<SVGSVGElement>>;
}[];
