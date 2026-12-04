import { getServerTranslator } from "@/i18n/locale";

export default async function HomePage() {
	const t = await getServerTranslator();

	return (
		<main className="container mx-auto max-w-3xl px-4 py-12">
			<h1 className="text-3xl font-semibold">{t("home.title")}</h1>
			<p className="text-muted-foreground mt-4">{t("home.comingSoon")}</p>
		</main>
	);
}
