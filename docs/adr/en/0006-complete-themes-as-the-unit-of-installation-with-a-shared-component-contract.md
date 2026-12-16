# 0006 — Complete themes as the unit of installation with a shared component contract

**Date:** 2026-12-13
**Status:** proposed
**Issue:** #12
**Supersedes:** —
**Superseded by:** —

## Context

The registry currently allows components to be installed one at a time. This makes it easy to mix pieces from different visual systems and leaves each project to reconstruct tokens, rules and motion. The new platform needs to install a coherent system and let projects switch themes without making agents learn a different API for equivalent components.

## Decision

- A complete theme is the unit of installation. It includes tokens, rules, motion, guidance and the components it offers.
- Each component publishes a presentation-independent contract: name, props, variants, the elements it replaces and intent.
- When two themes include a component with the same `slug`, its props and variants are identical. Each theme may offer a different set of components.
- The complete theme is published as a registry root item and declares its components and files as dependencies.

## Alternatives considered

- **Installing individual pieces from different themes.** This allows visually inconsistent combinations and provides no complete unit for an agent to follow.
- **Allowing each theme to define a different API.** Switching themes would require relearning components and would break the shared contract that helps agents work consistently.

## Consequences

Installation delivers a complete system, and the verifier can read its rules from a manifest. Themes must keep contracts compatible when they share components, and the platform must validate that compatibility. A theme may omit components it does not need.
