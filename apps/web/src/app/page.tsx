import { HomeHero, HomeShell } from "@/components/home";
import { SiteHeader } from "@/components/site-header";

export default function HomePage() {
	return (
		<>
			<SiteHeader />
			<HomeShell>
				<HomeHero />
			</HomeShell>
		</>
	);
}
