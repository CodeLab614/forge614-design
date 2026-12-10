"use client";

import { useI18n } from "@forge614-design/i18n/react";
import type { AnyIconVariant } from "@forge614-design/icons";
import { CopyButton } from "../../copy";
import { USAGE_IMPORT_BASE } from "./constants";
import { variantSlug } from "./helpers/commands";
import { formatJsx } from "./helpers/format-jsx";

export function SheetUsage({
	name,
	slug,
	variant,
	size,
	primary,
	secondary,
}: {
	readonly name: string;
	readonly slug: string;
	readonly variant: AnyIconVariant;
	readonly size: number;
	readonly primary?: string;
	readonly secondary?: string;
}) {
	const { t } = useI18n();
	const jsx = formatJsx({ name, variant, size, primary, secondary });
	const modulePath = `${USAGE_IMPORT_BASE}/${slug}-${variantSlug(variant)}`;
	const snippet = `import { ${name}${variant} } from "${modulePath}";\n\n${jsx}`;
	const jsxTagEnd = jsx.indexOf(" ");
	const jsxTag = jsx.slice(0, jsxTagEnd);
	const jsxAttributes = jsx.slice(jsxTagEnd);
	const highlightedAttributes = [];
	const attributePattern = /(\w+)=(\{[^}]*\}|"[^"]*")/g;
	let cursor = 0;
	for (const match of jsxAttributes.matchAll(attributePattern)) {
		const fullMatch = match[0];
		const attribute = match[1];
		const value = match[2];
		const index = match.index ?? cursor;
		if (index > cursor)
			highlightedAttributes.push(jsxAttributes.slice(cursor, index));
		highlightedAttributes.push(
			<span className="text-code-attr" key={`attribute-${index}`}>
				{attribute}
			</span>,
			"=",
		);
		if (value?.startsWith('"')) {
			highlightedAttributes.push(
				<span className="text-code-str" key={`string-${index}`}>
					{value}
				</span>,
			);
		} else if (value?.startsWith("{")) {
			const number = value.slice(1, -1);
			highlightedAttributes.push(
				"{",
				/^\d+$/.test(number) ? (
					<span className="text-code-num" key={`number-${index}`}>
						{number}
					</span>
				) : (
					number
				),
				"}",
			);
		}
		cursor = index + fullMatch.length;
	}
	if (cursor < jsxAttributes.length)
		highlightedAttributes.push(jsxAttributes.slice(cursor));
	return (
		<section className="grid gap-2">
			<div className="flex items-center justify-between">
				<h3 className="text-quiet text-[13px] font-medium">
					{t("icons.usage")}
				</h3>
				<span className="text-quiet bg-surface rounded-md px-2 py-1 text-xs">
					{t("icons.usageSame")}
				</span>
			</div>
			<div className="bg-surface grid gap-2 rounded-[15px] p-3">
				{/* i18n-ignore: This block displays source code syntax and identifiers. */}
				<pre className="text-code-text overflow-x-auto font-mono text-[12px] leading-5">
					<span className="text-code-kw">import</span>
					{" { "}
					<span className="text-code-tag">
						{name}
						{variant}
					</span>
					{" } "}
					{/* i18n-ignore: Source code keyword. */}
					<span className="text-code-kw">from</span>{" "}
					<span className="text-code-str">"{modulePath}"</span>
					{";\n\n"}
					<span className="text-code-tag">{jsxTag}</span>
					{highlightedAttributes}
				</pre>
				<CopyButton
					text={snippet}
					label={t("icons.copy.usageLabel")}
					className="text-dim justify-self-end px-2 text-xs"
				/>
			</div>
			{variant === "Color" || variant === "Mono" ? (
				<p className="text-dim text-[12px] leading-5">
					{/* i18n-ignore: Prop names are code identifiers and remain untranslated. */}
					{t("icons.usagePropsPrefix")} <code>size</code>
					{variant === "Mono" ? (
						<>
							{/* i18n-ignore: Prop name is a code identifier. */},{" "}
							<code>color</code>
						</>
					) : null}{" "}
					{/* i18n-ignore: Prop name is a code identifier. */}
					{t("icons.usagePropsMiddle")} <code>label</code>{" "}
					{t("icons.usagePropsSuffix")}{" "}
					{/* i18n-ignore: Prop name is a code identifier. */}
					<code>className</code> {t("icons.usagePropsWebOnly")}
				</p>
			) : (
				<p className="text-dim text-[12px] leading-5">
					{/* i18n-ignore: Prop names are code identifiers and remain untranslated. */}
					{t("icons.usagePropsPrefix")} <code>size</code>, <code>color</code>,{" "}
					{/* i18n-ignore: Prop name is a code identifier. */}
					<code>secondaryColor</code> {t("icons.usagePropsMiddle")}{" "}
					{/* i18n-ignore: Prop name is a code identifier. */}
					<code>label</code> {t("icons.usagePropsSuffix")}{" "}
					{/* i18n-ignore: Prop name is a code identifier. */}
					<code>className</code> {t("icons.usagePropsWebOnly")}
				</p>
			)}
		</section>
	);
}
