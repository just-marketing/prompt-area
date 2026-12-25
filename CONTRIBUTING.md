# Contributing to Prompt Area

Thanks for your interest in contributing! This guide will help you get started.

## Development Setup

```bash
pnpm install          # Install dependencies (pnpm required)
pnpm dev              # Start dev server (Next.js + Turbopack)
```

> **Note:** This project enforces pnpm. Running `npm install` or `yarn install` will fail.

## Making Changes

1. Fork the repository and create a branch from `main`
2. Make your changes in `packages/prompt-area/src/` for component code (this is the single source of truth for both the npm package and the shadcn registry)
3. Add or update tests in `__tests__/` directories alongside the code you changed
4. Run the checks below before submitting

## Code Quality

Before submitting a pull request, make sure all checks pass:

```bash
pnpm lint             # Lint with ESLint (warnings fail too)
pnpm typecheck        # Type-check with TypeScript
pnpm test             # Run tests with Vitest
pnpm build            # Verify production build (docs site)
pnpm package:build    # Verify the npm package builds
pnpm package:check    # Validate package exports & types
```

If you change code in the package, also run `pnpm --filter prompt-area size`, which
checks the size limits that CI enforces.

To prove that a refactoring or a size reduction changes nothing for users, compare
your build with a build of `main`:

```bash
git worktree add ../prompt-area-main origin/main
(cd ../prompt-area-main && pnpm install && pnpm package:build)
pnpm package:build
pnpm package:compare ../prompt-area-main/packages/prompt-area/dist
```

This prints both sizes and typing speeds, and fails if an editing session in Chromium
behaves or looks different. Set `BENCH_CHROME` to the path of your Chromium.

A pre-commit hook (via Lefthook) will automatically lint and format staged files.

## Releasing

Merging a release pull request publishes the package. Nobody pushes to `main` or
creates tags by hand.

1. Describe user-facing changes under a `## Unreleased` heading at the top of
   [`packages/prompt-area/CHANGELOG.md`](packages/prompt-area/CHANGELOG.md).
2. Do a size pass, and merge it before the release. Run
   `pnpm package:build && pnpm --filter prompt-area size`, trim what you can
   without changing behavior, and lower the limits in
   [`.size-limit.json`](packages/prompt-area/.size-limit.json) to match.
3. On a branch, run `pnpm release 0.8.0`. It bumps the version and turns that
   heading into `## 0.8.0`.
4. Revise the "Install with an AI agent" prompt for the new version: update
   `INSTALL_PROMPT` in [`lib/install-prompt.ts`](lib/install-prompt.ts) with what the
   changelog adds, copy it to `README.md` and `public/llms-full.txt`, and set
   `INSTALL_PROMPT_VERSION`. The tests fail until the version and the copies match.
5. Commit as `chore(release): prompt-area@0.8.0`, open a pull request and merge it.

[`release.yml`](.github/workflows/release.yml) then publishes to npm and creates
the `v0.8.0` tag and GitHub release with the changelog section as its notes. If a
run fails, re-run it: finished work is skipped.

Publishing uses npm trusted publishing, so there is no npm token. The one-time
setup is described at the top of the workflow file.

## Code Style

- Code is formatted with Prettier — run `pnpm format` to auto-fix
- Follow existing patterns in the codebase
- Use TypeScript strict mode — no `any` types without justification
- Keep the zero-dependency philosophy for the core component

## Pull Requests

- Keep PRs focused — one feature or fix per PR
- Write a clear description of what changed and why
- Include before/after screenshots for visual changes
- Make sure CI passes before requesting review

## Reporting Issues

- Use GitHub Issues to report bugs or request features
- Include a minimal reproduction when reporting bugs
- Check existing issues before creating a new one

## Project Structure

```
packages/prompt-area/src/  # The distributed source (npm package + shadcn registry)
├── prompt-area/             # Core component
├── action-bar/              # Toolbar component
├── status-bar/              # Status display component
├── compact-prompt-area/     # Pill-shaped collapsible variant
├── chat-prompt-layout/      # Chat UI layout component
└── helpers/                 # Server-safe re-exports

app/
├── page.tsx                 # Landing page
└── examples/                # Interactive demos
```

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
