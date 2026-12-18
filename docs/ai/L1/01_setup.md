# Setup and tests

Use the Node engine and pinned pnpm version from `package.json`.
```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm exec vitest run
pnpm run docs:check
```
Vitest runs both unit and wire projects. Use `pnpm exec vitest run --project unit agentkit` for a focused pass. Build both module formats before evaluating the packaged SDK.
