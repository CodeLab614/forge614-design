# 0007 — Own forge614-design tool on top of the registry with a fingerprint lock

**Date:** 2026-12-13
**Status:** proposed
**Issue:** #12
**Supersedes:** —
**Superseded by:** —

## Context

The shadcn-compatible registry distributes files, but its workflow alone does not install and maintain the controls required by a complete theme. The project needs to record which theme and versions each consumer installed, detect edited components, and connect installation, updates and verification in one workflow. Publishing the tool to npm is outside this issue.

## Decision

- Create `packages/cli`, a private monorepo package named `forge614-design` that works on top of the existing registry.
- The tool installs the complete theme in the consumer project and configures its instructions and hooks there.
- It writes `forge614-design.lock` with the theme, theme version, registry version and URL, agents, hook command, and a SHA-256 fingerprint for every installed file. Fingerprints normalize line endings.
- The tool uses those fingerprints to detect customized files and report them during relevant operations.

## Alternatives considered

- **Using only the shadcn CLI (approach A).** It cannot guarantee the project's required “always” behavior or reliably report when an installed file has been customized.

## Consequences

Installed code continues to live in the consumer project, and the registry retains its distribution role. The team takes on the cost of maintaining a custom CLI and its compatibility with the registry. The package is private in this project; publishing to npm can be decided later.
