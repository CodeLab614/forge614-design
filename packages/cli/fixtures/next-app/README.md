# Next.js fixture

This minimal Next.js app is used by the `forge614-design` end-to-end tests.
To try it manually, copy this directory, configure the local registry, then run
`bun install` and `bun run dev` in the copy.

`FORGE614_DESIGN_SKIP_PACKAGE_INSTALL=1` is a test-only switch used by the
end-to-end tests to prevent the CLI from invoking a package manager.
`FORGE614_DESIGN_STATE_DIR` can point hook state at an isolated temporary root
when testing; hook state is stored below it by project hash.
