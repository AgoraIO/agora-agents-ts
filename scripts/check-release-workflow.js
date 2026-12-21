#!/usr/bin/env node

const fs = require("node:fs");

function fail(message) {
    console.error(message);
    process.exitCode = 1;
}

function readJson(path) {
    return JSON.parse(fs.readFileSync(path, "utf8"));
}

const rootPackage = readJson("package.json");
const compatPackage = readJson("compat/agora-agent-server-sdk/package.json");
const rootVersion = rootPackage.version;
const compatVersion = compatPackage.version;
const compatDependency = compatPackage.dependencies?.["agora-agents"];

if (compatVersion !== rootVersion) {
    fail(`Compat package version (${compatVersion}) must match root package version (${rootVersion}).`);
}

if (compatDependency !== `^${rootVersion}`) {
    fail(`Compat package dependency on agora-agents (${compatDependency}) must be ^${rootVersion}.`);
}

const releaseWorkflow = fs.readFileSync(".github/workflows/release.yml", "utf8");
const requiredWorkflowMarkers = [
    ["contents: write", "release workflow must have contents: write so it can create GitHub releases"],
    ["gh release create", "release workflow must create a GitHub release when one does not exist"],
    ["gh release edit", "release workflow must update an existing GitHub release"],
    ["release_notes.md", "release workflow must generate and use a release notes file"],
    [
        'node scripts/npm-dist-tag.js "$ROOT_NAME"',
        "release workflow must choose the primary npm dist-tag with scripts/npm-dist-tag.js (see RELEASING.md)",
    ],
    [
        'node scripts/npm-dist-tag.js "$COMPAT_NAME"',
        "release workflow must choose the compat npm dist-tag with scripts/npm-dist-tag.js (see RELEASING.md)",
    ],
    ['--tag "$NPM_DIST_TAG"', "primary package must publish with NPM_DIST_TAG"],
    ['--tag "$COMPAT_NPM_DIST_TAG"', "compat package must publish with COMPAT_NPM_DIST_TAG"],
];

for (const [marker, message] of requiredWorkflowMarkers) {
    if (!releaseWorkflow.includes(marker)) {
        fail(message);
    }
}

// npm dist-tag mapping. See "npm `latest` stays on v2 for now" in RELEASING.md.
const { distTagFor } = require("./npm-dist-tag.js");
const unreadable = () => {
    throw new Error("npm view failed");
};
const distTagCases = [
    ["3.0.0", "2.21.0", "next"],
    ["3.0.1", "3.0.0", "latest"],
    ["3.2.0", "4.0.0", "latest"],
    ["3.0.0-alpha.5", unreadable, "alpha"],
    ["3.1.0-beta.1", unreadable, "beta"],
    ["3.1.0-rc.1", unreadable, "rc"],
    ["3.1.0-preview.1", unreadable, "next"],
    ["v3.0.0", "2.21.0", Error],
    ["3.0", "2.21.0", Error],
    ["not-a-version", "2.21.0", Error],
    ["3.0.0", unreadable, Error],
    ["3.0.0", "", Error],
];

for (const [version, latest, expected] of distTagCases) {
    const readLatest = typeof latest === "function" ? latest : () => latest;
    let actual;
    try {
        actual = distTagFor(version, readLatest);
    } catch {
        actual = Error;
    }
    if (actual !== expected) {
        const show = (value) => (value === Error ? "an error" : value);
        fail(`npm dist-tag for ${version} should be ${show(expected)}, got ${show(actual)}.`);
    }
}

if (process.exitCode) {
    process.exit(process.exitCode);
}

console.log("Release metadata and workflow checks passed.");
