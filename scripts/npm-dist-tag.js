#!/usr/bin/env node

// Prints the npm dist-tag for a release: node scripts/npm-dist-tag.js <package> <version>
//
// Prereleases map to alpha, beta, rc or next. A stable version gets `latest` only
// if the package's current npm `latest` already has the same or a higher major.
// Otherwise it gets `next`, so 3.0.0 does not replace 2.x as `latest`.
// See "npm `latest` stays on v2 for now" in RELEASING.md before changing this.

const { execFileSync } = require("node:child_process");

const SEMVER =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+[0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*)?$/;

function parseVersion(version, label) {
    const match = SEMVER.exec(String(version ?? "").trim());
    if (!match) {
        throw new Error(`${label} is not a valid version: "${version}"`);
    }
    return { major: Number(match[1]), prerelease: match[4] };
}

function prereleaseTag(prerelease) {
    if (/^alpha\./.test(prerelease)) return "alpha";
    if (/^beta\./.test(prerelease)) return "beta";
    if (/^rc\./.test(prerelease)) return "rc";
    return "next";
}

// Pure mapping used by the release workflow and by check-release-workflow.js.
// readLatest is only called for stable versions.
function distTagFor(version, readLatest) {
    const parsed = parseVersion(version, "Release version");
    if (parsed.prerelease !== undefined) {
        return prereleaseTag(parsed.prerelease);
    }
    const latest = parseVersion(readLatest(), "Current npm latest");
    return latest.major >= parsed.major ? "latest" : "next";
}

function readNpmLatest(packageName) {
    const output = execFileSync("npm", ["view", packageName, "dist-tags.latest"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "inherit"],
    });
    return output.trim();
}

module.exports = { distTagFor };

if (require.main === module) {
    const [packageName, version] = process.argv.slice(2);
    if (!packageName || !version) {
        console.error("Usage: node scripts/npm-dist-tag.js <package> <version>");
        process.exit(1);
    }
    try {
        console.log(distTagFor(version, () => readNpmLatest(packageName)));
    } catch (error) {
        console.error(`Could not choose an npm dist-tag for ${packageName}@${version}: ${error.message}`);
        process.exit(1);
    }
}
