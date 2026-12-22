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

if (!rootVersion.startsWith("2.")) {
    fail(`Package version (${rootVersion}) must be 2.x on the v2 maintenance branch.`);
}

const releaseWorkflow = fs.readFileSync(".github/workflows/release.yml", "utf8");
const [beforePublish] = releaseWorkflow.split("npm publish ", 1);
if (!beforePublish.includes("node scripts/check-release-workflow.js")) {
    fail("Release workflow must validate v2 package metadata before publishing to npm.");
}

const requiredWorkflowMarkers = [
    ["contents: write", "release workflow must have contents: write so it can create GitHub releases"],
    ["gh release create", "release workflow must create a GitHub release when one does not exist"],
    ["gh release edit", "release workflow must update an existing GitHub release"],
    ["--latest=false", "release workflow must not mark a v2 patch as latest once a newer major is stable"],
    ["scripts/npm-dist-tag.js", "release workflow must choose the npm dist-tag for v2 patches"],
    [
        'npm publish --access public --tag "$NPM_DIST_TAG"',
        "release workflow must publish with an explicit npm dist-tag",
    ],
    ["release_notes.md", "release workflow must generate and use a release notes file"],
];

for (const [marker, message] of requiredWorkflowMarkers) {
    if (!releaseWorkflow.includes(marker)) {
        fail(message);
    }
}

if (process.exitCode) {
    process.exit(process.exitCode);
}

console.log("Release metadata and workflow checks passed.");
