# 0004 — Brand variants with fixed colors and per-variant attribution

**Date:** 2026-12-09
**Status:** proposed
**Issue:** #5
**Supersedes:** —
**Superseded by:** —

## Context

The icon contract only distinguishes drawing variants and supports at most two configurable tones. Brand logos can have a monochrome version and another with several original colors, and their sources may require different attribution. The existing `brands` category identifies those entries in the catalog.

## Decision

Brands use `Mono` and `Color`, and register only the versions they have. Ordinary icons keep `Fill`, `Outline`, `DuoTone`, and `DuoToneOutline`.

`Mono` reuses `Fill` geometry and props, including `color`. `Color` keeps solid hexadecimal fills, supports any number of colors, and exposes only `size` and `label` (plus web `className`). Props, theme, and context never change its colors.

Registration rejects gradients, masks, `clip-path`, opacity, `<defs>`, strokes, and `currentColor` in `Color`. Default attribution lives in `attribution.json`; `variants` can override it by slug. The catalog and registry publish each variant's effective attribution.

`Wordmark` and `WordmarkColor` are reserved for a future decision when a brand needs non-square proportions.

## Alternatives considered

Treating each version as a separate icon would duplicate brands in the catalog and fail to group their versions in one detail view. One entry per brand, discriminated by the `brands` category, is retained.

## Consequences

The public contract gains brand variants and a fixed-color factory for web and React Native. The registry gains `mono` and `color` items without publishing a new frozen version. The initial scope does not decide how to represent gradients or wordmarks; those will be reviewed when real source files require them.
