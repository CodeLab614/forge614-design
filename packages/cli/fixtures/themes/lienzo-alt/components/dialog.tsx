import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import * as React from "react";
import { cn } from "@/lib/utils";

export const Dialog = BaseDialog.Root;

function DialogContent({
	className,
	children,
	...props
}: React.ComponentProps<typeof BaseDialog.Popup>) {
	return (
		<BaseDialog.Portal>
			<BaseDialog.Backdrop className="bg-ink/80 inset-zero fixed" />
			<BaseDialog.Popup
				className={cn(
					"inset-x-content w-dialog rounded-dialog bg-raised p-section text-fg fixed top-1/2 mx-auto max-w-full -translate-y-1/2",
					className,
				)}
				{...props}
			>
				{children}
			</BaseDialog.Popup>
		</BaseDialog.Portal>
	);
}

export const DialogTrigger = BaseDialog.Trigger;
export const DialogClose = BaseDialog.Close;
export const DialogTitle = React.forwardRef<
	HTMLHeadingElement,
	React.ComponentProps<typeof BaseDialog.Title>
>(({ className, ...props }, ref) => (
	<BaseDialog.Title
		ref={ref}
		className={cn("text-title text-fg font-semibold", className)}
		{...props}
	/>
));
DialogTitle.displayName = "DialogTitle";
export const DialogDescription = BaseDialog.Description;
export { DialogContent };
