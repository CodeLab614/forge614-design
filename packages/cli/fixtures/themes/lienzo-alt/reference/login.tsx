import { Button } from "../components/button";
import { Card } from "../components/card";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
	DialogTrigger,
} from "../components/dialog";
import { Input } from "../components/input";
import { Segmented, SegmentedItem } from "../components/segmented";

export function LoginReference() {
	return (
		<main className="bg-ink p-page font-body text-fg flex min-h-screen items-center justify-center">
			<Card className="w-dialog space-y-section max-w-full">
				<header className="space-y-compact text-center">
					<p className="text-small text-quiet">Welcome back</p>
					<h1 className="text-title font-semibold">Sign in to your account</h1>
				</header>
				<Segmented aria-label="Sign in method" defaultValue="email">
					<SegmentedItem
						value="email"
						startIcon={<span aria-hidden="true">@</span>}
					>
						Email
					</SegmentedItem>
					<SegmentedItem
						value="passkey"
						startIcon={<span aria-hidden="true">⌘</span>}
					>
						Passkey
					</SegmentedItem>
				</Segmented>
				<form className="space-y-content">
					<div className="space-y-compact">
						<label htmlFor="email" className="text-small text-quiet">
							Email
						</label>
						<Input
							id="email"
							name="email"
							type="email"
							autoComplete="email"
							placeholder="you@example.com"
						/>
					</div>
					<div className="space-y-compact">
						<label htmlFor="password" className="text-small text-quiet">
							Password
						</label>
						<Input
							id="password"
							name="password"
							type="password"
							autoComplete="current-password"
							placeholder="Enter your password"
						/>
					</div>
					<Button type="submit" className="w-full">
						Continue
					</Button>
				</form>
				<p className="text-caption text-quiet text-center">
					By continuing, you agree to our terms and privacy policy.
				</p>
				<Dialog>
					<DialogTrigger className="text-small text-quiet hover:text-fg focus-visible:outline-indigo w-full underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2">
						Need help signing in?
					</DialogTrigger>
					<DialogContent>
						<DialogTitle>Sign-in help</DialogTitle>
						<DialogDescription className="mt-content text-small text-quiet">
							Check your email address or reset your password to regain access.
						</DialogDescription>
						<DialogClose className="mt-section rounded-control bg-soft px-control py-compact text-small text-fg focus-visible:outline-indigo focus-visible:outline-2 focus-visible:outline-offset-2">
							Close
						</DialogClose>
					</DialogContent>
				</Dialog>
			</Card>
		</main>
	);
}
