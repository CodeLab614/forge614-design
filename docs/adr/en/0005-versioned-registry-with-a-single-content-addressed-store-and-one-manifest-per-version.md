# 0005 — Versioned registry with a single content-addressed store and one manifest per version

**Date:** 2026-12-10
**Status:** proposed
**Issue:** #10
**Supersedes:** —
**Superseded by:** —

## Context

Today each published version is stored as a complete directory under `apps/web/public/r/<version>/`. The Issue #4 decision guarantees that a published version is never overwritten and its URLs omit `v`, but each version repeats almost all of its files. Between `0.1.0` and `0.2.0`, 440 of 444 files are byte-identical; only `icon-core.json`, `icon-base.json`, `icon-native-base.json`, and `registry.json` change. Keeping complete copies makes the repository grow without equivalent changes.

## Decision

Outside `public`, the repository keeps a single store at `apps/web/registry/store/<sha256>.json`, storing each distinct content only once. Each `apps/web/registry/versions/<version>.json` lists, in order, the published relative paths and the SHA-256 hash of their bytes; it includes `registry.json`.

Release compiles and formats in staging as before, adds only missing objects, and creates the version manifest atomically. An existing version is never overwritten. `registry:materialize` recreates `public/r` before `dev` and `build`, removing stale output only inside that directory. Version discovery, the icons index, and validation read from the store and manifests.

Versioned and unversioned URLs, and the exact bytes they serve, remain unchanged. A published version never changes.

## Alternatives considered

- **Complete copies per version (current approach):** repeats identical files and unnecessarily increases repository size.
- **Directories with only changes and backward lookup:** requires deletion markers, makes reconstruction fragile, and allows changing an old version to affect all later versions.
- **Rebuilding from Git tags:** already rejected in Issue #4; tags are not the publication format or a source independent of repository history.

## Consequences

The repository keeps one copy per content and a small manifest per version. Materialization adds an automatic step to development and builds, so both modes and `next start` continue serving the expected public tree. The store is excluded from formatting and is never modified after its hash is calculated; validation detects missing, altered, and orphaned objects. `public/r` becomes generated output and is no longer versioned. Existing versions must be migrated by checking paths and SHA-256 hashes against their original files before removing the directories.
