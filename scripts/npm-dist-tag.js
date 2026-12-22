#!/usr/bin/env node

// Prints the npm dist-tag for a release from this maintenance branch.
//
// npm moves `latest` to whatever is published without a tag. Once a newer major
// is the stable release, a v2 patch must use its own tag, or a plain
// `npm install` would go back to v2.
//
// Usage: node scripts/npm-dist-tag.js <version being released> <current latest version>

function major(version) {
    const match = /^(\d+)\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/.exec(version ?? "");
    if (!match) {
        console.error(`Not a valid version: "${version ?? ""}"`);
        process.exit(1);
    }
    return Number(match[1]);
}

const [version, latest] = process.argv.slice(2);
const releaseMajor = major(version);
const latestMajor = major(latest);

if (version.includes("-")) {
    console.log(`v${releaseMajor}-next`);
} else if (latestMajor > releaseMajor) {
    console.log(`v${releaseMajor}-latest`);
} else {
    console.log("latest");
}
