import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const buttonStyles = cva(
	"gap-compact rounded-control focus-visible:outline-indigo inline-flex items-center justify-center font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50",
	{
		variants: {
			variant: {
				primary: "bg-indigo text-on-fg hover:opacity-90",
				secondary: "bg-soft text-fg hover:bg-raised",
				quiet: "text-quiet hover:bg-soft hover:text-fg bg-transparent",
			},
			size: {
				small: "px-control text-small min-h-control-sm",
				medium: "px-content text-body min-h-control-lg",
				large: "px-section text-body min-h-control-xl",
			},
		},
		defaultVariants: { variant: "primary", size: "medium" },
	},
);

export interface ButtonProps
	extends React.ButtonHTMLAttributes<HTMLButtonElement>,
		VariantProps<typeof buttonStyles> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
	({ className, variant, size, ...props }, ref) => (
		<button
			ref={ref}
			className={cn(buttonStyles({ variant, size }), className)}
			{...props}
		/>
	),
);
Button.displayName = "Button";
