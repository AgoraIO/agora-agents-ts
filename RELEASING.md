# Releasing v2

This branch releases **v2** of the SDK. The steps for v3 are in `RELEASING.md` on [`main`](https://github.com/AgoraIO/agora-agents-ts/blob/main/RELEASING.md).

| Line | Branch | Tags | Changes allowed |
|---|---|---|---|
| v2 | `release/v2.x` | `v2.x.y` | Fixes and small compatible additions |
| v3 | `main` | `v3.x.y` | Current development |

Never merge one branch into the other. If a fix belongs in both, open a pull request for each. The two versions use different APIs, so adapt the fix instead of copying it.

## Before you tag

**Pushing a `v*` tag starts the release, and a published version can't be replaced.** Coding agents must get a maintainer's approval before creating or pushing a tag.

1. Merge the fix into `release/v2.x` through a pull request.
2. In a release pull request, add a dated `## [v2.21.1]` section to `changelog.md` and update the version in:

- `package.json` and `compat/agora-agent-server-sdk/package.json`: run `pnpm release:prepare 2.21.1`
- `src/BaseClient.ts`: both version headers
- `src/version.ts`

3. Run the checks:

```sh
pnpm release:check
pnpm build
pnpm test:unit --run
```

4. Merge the release pull request and wait for CI to pass on `release/v2.x`.

## Tag the release

Replace `v2.21.1` with your version. Check that the first command's output is the release commit before you go on.

```sh
git fetch origin && git log -1 --oneline origin/release/v2.x
git tag -s v2.21.1 origin/release/v2.x -m "v2.21.1"
git push origin v2.21.1
```

## What gets published

- The tag publishes to npm. Once v3 is npm's `latest`, v2 patches go out under `v2-latest`, so plain `npm install agora-agents` stays on v3. People on `agora-agents@2` or `^2.21.0` get the patch.
- Don't publish by hand without `--tag v2-latest`. npm would make v2 the default install again.
- Once a stable v3 exists, the GitHub release isn't marked "Latest".

## After the release

Check that the release workflow passed, the GitHub release has the right notes, and a fresh install gets the version you expect.
