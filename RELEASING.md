# Releasing v3

This branch releases **v3** of the SDK. The steps for v2 are in `RELEASING.md` on [`release/v2.x`](https://github.com/AgoraIO/agora-agents-ts/blob/release/v2.x/RELEASING.md).

| Line | Branch | Tags | Changes allowed |
|---|---|---|---|
| v2 | `release/v2.x` | `v2.x.y` | Fixes and small compatible additions |
| v3 | `main` | `v3.x.y` | Current development |

Never merge one branch into the other. If a fix belongs in both, open a pull request for each. The two versions use different APIs, so adapt the fix instead of copying it.

## Before you tag

**Pushing a `v*` tag starts the release, and a published version can't be replaced.** Coding agents must get a maintainer's approval before creating or pushing a tag.

1. Merge the fix into `main` through a pull request.
2. In a release pull request, add a dated `## [v3.0.1]` section to `changelog.md` and update the version in:

- `package.json` and `compat/agora-agent-server-sdk/package.json`: run `pnpm release:prepare 3.0.1`
- `src/version.ts`: the version headers use it

3. Run the checks:

```sh
pnpm release:check
pnpm build
pnpm test:unit --run
```

4. Merge the release pull request and wait for CI to pass on `main`.

## Tag the release

Replace `v3.0.1` with your version. Check that the first command's output is the release commit before you go on.

```sh
git fetch origin && git log -1 --oneline origin/main
git tag -s v3.0.1 origin/main -m "v3.0.1"
git push origin v3.0.1
```

## What gets published

- The tag publishes `agora-agents` and the `agora-agent-server-sdk` compatibility package to npm. `scripts/npm-dist-tag.js` chooses each package's npm dist-tag.
- A stable version becomes `latest`, the default install, only if that package's npm `latest` is already on the same major or a higher one. Otherwise it publishes under `next`. See the next section.
- Tags such as `v3.1.0-beta.1` publish under `beta` (`-alpha.` under `alpha`, `-rc.` under `rc`, any other prerelease under `next`) and are marked as prereleases on GitHub.
- If a version is invalid or npm's `latest` can't be read, the workflow stops before publishing anything.

## npm `latest` stays on v2 for now

Some docs still install the package without a version, and those readers must keep getting v2 until those docs set the version. So for now:

- **The rule:** a stable release goes to `latest` only if the package's current npm `latest` has the same or a higher major. Otherwise it goes to `next`. 3.0.0 therefore publishes under `next`, `latest` stays on 2.x, and v2 patches from `release/v2.x` still become `latest`.
- **Installs:** our docs install v3 with `npm install agora-agents@3` (`pnpm add agora-agents@3`, `yarn add agora-agents@3`). Keep the `@3` until `latest` is promoted.
- **Promoting v3:** once the owner approves, a maintainer with npm access runs, for the version to promote:

  ```sh
  npm dist-tag add agora-agents@X.Y.Z latest
  npm dist-tag add agora-agent-server-sdk@X.Y.Z latest
  ```

  After that, later 3.x stable releases go to `latest` automatically.
- **Later:** once everyone is on v3, this rule and the `@3` in install commands will be simplified.

Coding agents must not change this logic, run `npm dist-tag` or publish.

## After the release

Check that the release workflow passed, the GitHub release has the right notes, and a fresh install gets the version you expect.
