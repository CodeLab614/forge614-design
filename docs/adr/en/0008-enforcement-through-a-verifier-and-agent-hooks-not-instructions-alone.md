# 0008 — Enforcement through a verifier and agent hooks, not instructions alone

**Date:** 2026-12-13
**Status:** proposed
**Issue:** #12
**Supersedes:** —
**Superseded by:** —

## Context

Instructions in `AGENTS.md`, `DESIGN.md` or skills provide context, but do not prevent an agent from generating components or styles outside the theme. The platform needs to stop common deviations with the same result for the same code, and provide a check that can also run in automation.

## Decision

- The tool includes a deterministic `check` verifier that evaluates application code against the theme's rules and tokens.
- Hooks for selected agents run the check in the project and stop normal deviations. They live in project files, are versioned, and do not change the person's global configuration.
- `doctor` warns when hooks have been disabled or modified.
- The reasonable guarantee has two levels: hooks stop normal deviations; the hard guarantee is running `check` in CI or a pre-commit that the agent does not control.
- Installed theme files are identified through the lock and checked by fingerprint; customizations are reported.

## Alternatives considered

- **Instructions alone** (`AGENTS.md`, `DESIGN.md` and skills). They are context an agent can ignore and provide no executable barrier.
- **An AI reviewer as the primary mechanism.** It is not deterministic and may reach different conclusions for the same change.
- **Hooks in the user's global configuration.** They do not travel with a cloned project and alter settings outside the repository.

## Consequences

Hooks reduce normal workflow mistakes, but they do not inspect every terminal command. CI or pre-commit must run `check` when the hard guarantee is needed. Hook coverage varies with the events each agent exposes, and `doctor` must describe that capability.
