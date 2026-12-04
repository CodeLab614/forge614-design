import { useId } from "react";

export function NavItem({
	label,
	comingSoon,
}: {
	readonly label: string;
	readonly comingSoon: string;
}) {
	const descriptionId = useId();

	return (
		<span
			aria-disabled="true"
			aria-describedby={descriptionId}
			// biome-ignore lint/a11y/noNoninteractiveTabindex: Focus reveals the item's coming-soon description.
			tabIndex={0}
			className="group text-dim focus-visible:outline-indigo relative cursor-default outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
		>
			{label}
			<span
				id={descriptionId}
				className="bg-raised text-quiet pointer-events-none absolute top-full left-1/2 z-10 mt-2 -translate-x-1/2 -translate-y-1 rounded-[8px] px-2 py-1 text-xs whitespace-nowrap opacity-0 transition-[opacity,transform] duration-200 group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 motion-reduce:translate-y-0 motion-reduce:transition-none"
			>
				{comingSoon}
			</span>
		</span>
	);
}
