# 0001 — Clean monorepo distributed through a shadcn registry instead of an npm package

**Date:** 2026-12-02
**Status:** proposed
**Issue:** #2
**Supersedes:** —
**Superseded by:** —

## Context

Interactive components and icons are designed and rebuilt in every project (RapidAuth, internal apps and future projects). There is no single source where an icon can be registered or a GSAP micro-interaction polished once, previewed and then brought into the project that needs it without copying code by hand or coupling apps to private packages.

The available full-stack templates bring database, authentication, email and infrastructure that a design system does not need. The full idea and its alternatives were discussed in Discussion #1.

## Decision

- `forge614-design` is a public monorepo with Bun workspaces and Turborepo, generated with `better-t-stack` without a backend (Next.js, Tailwind v4, Biome and Husky). It contains `apps/docs` (the interactive site), `packages/ui` (GSAP-animated components), `packages/icons` (Web and React Native icons) and `scripts/`.
- Distribution goes through a shadcn-compatible registry under the `@forge614-design` namespace: each project installs only what it uses with the shadcn CLI (`component/<slug>`, `icon/<slug>`, `icon-native/<slug>`) and the code stays in its own repository.
- No package is published to npm. The monorepo packages are private and exist to develop, test and generate the registry.
- Dependencies are pinned to exact versions (`bunfig.toml` with `exact = true`).

## Alternatives considered

- **Copying components and icons between repositories.** Fast at first, but every copy diverges right away and each bug and animation has to be fixed in every app separately.
- **Publishing packages to npm, public or private.** Adds build and publish steps, couples apps to bulk updates and, if private, complicates builds and CI with tokens.
- **Copy and paste from the site only, without a registry.** Good for exploring, but it is hard to keep icons and components with cross dependencies in sync across several projects.
- **Starting from a full-stack template.** It brings database, authentication and infrastructure unrelated to a design system, which would have to be removed and kept out.

## Consequences

- Each app keeps the installed code in its own Git and builds without network or tokens; in exchange, updates are pulled explicitly by running `shadcn add` again.
- The registry needs its own generator and versioning (Phase 2), with an immutable path per version and another for the latest stable release.
- The platform that hosts the site and the registry (GitHub Pages or Vercel) is still open in Discussion #1.
