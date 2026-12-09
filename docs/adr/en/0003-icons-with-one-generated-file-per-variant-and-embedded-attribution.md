# 0003 — Icons with one generated file per variant and embedded attribution

**Date:** 2026-12-04
**Status:** proposed
**Issue:** #4
**Supersedes:** —
**Superseded by:** —

## Context

The icons come from third-party sets whose licenses require attribution. The registry must let each project copy individual files and provide the same API for web and React Native. A single aggregated file per platform separates attribution from the icon being copied.

## Decision

- The `icons/<slug>/<variant>.svg` tree is the source registry, and `icons/<slug>/attribution.json` stores each icon's attribution.
- One file is generated per variant and platform with a semantic name (`users-fill.ts`). Its header states that the icon was adapted and preserves the name, source, author, license and URL: `// <Name> — adaptado de <source>[ «<original>»] (<author>) · <license> · <url>`.
- The factories and `resolve` form the shared core used as the base for registry items.
- Web and React Native share `size` and `label`, as well as the `color` and `secondaryColor` names where applicable. Web defaults to `currentColor` and the `--icon-secondary` variable; React Native keeps the SVG colors.
- The registry provides two items per variant: `icon/<slug>-<variant>` for web and `icon-native/<slug>-<variant>` for React Native.

## Alternatives considered

- **Three aggregated files, as in forge614.** Attribution does not travel with the copied variant.
- **One file per icon containing every variant.** It forces projects to install all four variants when they use only one.
- **A standalone file per variant with no shared core.** It repeats about one hundred lines of implementation in every file.
- **A separate JSON registry.** It would duplicate information already represented by the file tree.

## Consequences

- Copying a variant also installs the shared base item it needs.
- Each project installs only the variant it uses.
- Attribution travels with the copied file and is not lost when separated from the package.
- `icons:validate` checks attribution and detects drift between sources and generated files.
