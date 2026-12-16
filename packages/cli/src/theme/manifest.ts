import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { semverPattern } from "../semver";

export const NamespaceSchema = z.enum([
	"color",
	"radius",
	"spacing",
	"font",
	"shadow",
	"text",
]);
export type Namespace = z.infer<typeof NamespaceSchema>;

export const PropSpecSchema = z.object({
	type: z.string().min(1),
	required: z.boolean(),
	description: z.string().optional(),
});
export type PropSpec = z.infer<typeof PropSpecSchema>;

export const ThemeRulesSchema = z.object({
	forbidUtilities: z.array(z.string()),
	allowForbiddenUnder: z.array(z.string()).default([]),
	allowInlineStyleVars: z.literal(true),
});
export type ThemeRules = z.infer<typeof ThemeRulesSchema>;

export const SeparationTokensSchema = z.object({
	surfaces: z.array(z.string()).default([]),
	spacing: z.array(z.string()).default([]),
});

export const ColorTokenSchema = z.object({
	light: z.string(),
	dark: z.string(),
});

export const ComponentContractSchema = z.object({
	slug: z.string().min(1),
	name: z.string().min(1),
	props: z.record(z.string(), PropSpecSchema),
	variants: z.record(z.string(), z.array(z.string())).optional(),
	replaces: z.array(z.string()),
	intent: z.string(),
	files: z.array(z.string()),
	example: z.string(),
});
export type ComponentContract = z.infer<typeof ComponentContractSchema>;

export const MotionRulesSchema = z.object({
	durations: z.array(z.number().nonnegative()),
	curves: z.array(z.string().min(1)),
	respectReducedMotion: z.literal(true),
});
export type MotionRules = z.infer<typeof MotionRulesSchema>;

export const ThemeManifestSchema = z.object({
	name: z.string().min(1),
	version: z.string().regex(semverPattern, "Expected a semantic version"),
	title: z.string().min(1),
	description: z.string(),
	dependencies: z.record(z.string(), z.string()).default({}),
	peerDependencies: z.record(z.string(), z.string()).optional(),
	tokens: z.object({
		color: z.record(z.string(), ColorTokenSchema),
		radius: z.record(z.string(), z.string()),
		spacing: z.record(z.string(), z.string()),
		font: z.record(z.string(), z.string()),
		shadow: z.record(z.string(), z.string()),
		text: z.record(z.string(), z.string()),
	}),
	rules: ThemeRulesSchema,
	components: z.array(ComponentContractSchema),
	motion: MotionRulesSchema,
	guide: z.string(),
	separationTokens: SeparationTokensSchema.optional(),
});
export type ThemeManifest = z.infer<typeof ThemeManifestSchema>;

export function assertSharedContracts(manifests: ThemeManifest[]): void {
	const contracts = new Map<
		string,
		{
			theme: string;
			props: ComponentContract["props"];
			variants: ComponentContract["variants"];
		}
	>();

	for (const manifest of manifests) {
		for (const component of manifest.components) {
			const previous = contracts.get(component.slug);
			if (previous !== undefined) {
				if (
					!isDeepStrictEqual(previous.props, component.props) ||
					!isDeepStrictEqual(previous.variants, component.variants)
				) {
					throw new Error(
						`Component contract "${component.slug}" differs between themes "${previous.theme}" and "${manifest.name}".`,
					);
				}
			} else {
				contracts.set(component.slug, {
					theme: manifest.name,
					props: component.props,
					variants: component.variants,
				});
			}
		}
	}
}
