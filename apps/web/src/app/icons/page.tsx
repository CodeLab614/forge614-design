import { join } from "node:path";
import { ICON_CATALOG } from "@forge614-design/icons/catalog";
import type { Metadata } from "next";
import { IconsEmpty } from "../../components/icons-page/icons-empty";
import { IconsPageFrame } from "../../components/icons-page/icons-page-frame";
import { IconsStudio } from "../../components/icons-page/icons-studio";
import { SiteHeader } from "../../components/site-header";
import { getServerTranslator } from "../../i18n/locale";
import { readPublishedItems } from "../../lib/registry/published";

export async function generateMetadata(): Promise<Metadata> {
	const t = await getServerTranslator();
	return { title: `${t("icons.title")} · ${t("app.name")}` };
}

export default async function IconsPage() {
	const published = await readPublishedItems(join(process.cwd(), "public/r"));
	return (
		<IconsPageFrame>
			<SiteHeader variant="bare" active="icons" />
			<main
				className={`mx-auto w-full max-w-[1440px] px-[46px] pt-7 max-[639px]:px-4 ${ICON_CATALOG.length ? "pb-[160px] max-[639px]:pb-[220px]" : ""}`}
			>
				{ICON_CATALOG.length > 0 ? (
					<IconsStudio
						catalog={ICON_CATALOG}
						publishedItems={published.items}
					/>
				) : (
					<IconsEmpty />
				)}
			</main>
		</IconsPageFrame>
	);
}
