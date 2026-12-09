# 0002 — A single web app on a server with cookie-based locale

**Date:** 2026-12-04
**Status:** proposed
**Issue:** #4
**Supersedes:** —
**Superseded by:** —

## Context

The site must bring together the showcase, documentation, icons and pages for each theme. We need to choose how to host it and how to serve it in Spanish and English.

## Decision

- A single app in `apps/web` (formerly `apps/docs`) serves `/`, `/docs/...`, `/icons`, `/<theme>/...` and `/r/...`.
- It is hosted on a server platform such as Vercel or AWS; GitHub Pages is ruled out.
- It supports Spanish and English with forge614's locale system. The server reads the locale from the `locale` cookie.
- Locale prefixes are not added to routes, and `Accept-Language` is not consulted.

## Alternatives considered

- **Two apps, one for the site and one for documentation.** They would duplicate deployments and split pages that belong to the same product.
- **Locale in the URL.** It would be needed for static hosting and to index English as well; it is unnecessary with a server, and only Spanish will be indexed.
- **`next-intl`.** As explained in forge614 ADR 0008, it is exclusive to Next.js; the custom system lets us share the i18n core and adapt the React layer.

## Consequences

- Google indexes only Spanish content; English depends on the `locale` cookie.
- The registry is served from the same domain as the site.
- The site and registry are published in a single deployment.
