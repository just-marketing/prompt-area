// Prepare a release on the current branch.
//
//   pnpm release <version>     e.g. pnpm release 0.8.0
//
// Bumps packages/prompt-area/package.json and examples/basic, and turns the
// changelog's "## Unreleased" heading into "## <version>". It only edits files:
// commit them and open a pull request. Merging it publishes the version, see
// .github/workflows/release.yml.
import { readFileSync, writeFileSync } from 'node:fs'

const PACKAGE = 'packages/prompt-area/package.json'
const EXAMPLE = 'examples/basic/package.json'
const CHANGELOG = 'packages/prompt-area/CHANGELOG.md'

function fail(msg) {
  console.error(`\n✖ ${msg}\n`)
  process.exit(1)
}

const version = process.argv[2]?.replace(/^v/, '')
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  fail('Usage: pnpm release <version>   (e.g. pnpm release 0.8.0)')
}

const pkg = readFileSync(PACKAGE, 'utf8')
const current = JSON.parse(pkg).version
if (version.localeCompare(current, undefined, { numeric: true }) <= 0) {
  fail(`${version} is not higher than the current ${current}.`)
}

const changelog = readFileSync(CHANGELOG, 'utf8')
if (!/^## Unreleased$/m.test(changelog)) {
  fail(`${CHANGELOG} has no "## Unreleased" section. Describe the changes there first.`)
}

const example = readFileSync(EXAMPLE, 'utf8')
writeFileSync(PACKAGE, pkg.replace(`"version": "${current}"`, `"version": "${version}"`))
writeFileSync(EXAMPLE, example.replace(/("prompt-area": ")[^"]+/, `$1^${version}`))
writeFileSync(CHANGELOG, changelog.replace(/^## Unreleased$/m, `## ${version}`))

console.log(`
✓ Prepared prompt-area ${current} → ${version}
  Next, revise INSTALL_PROMPT in lib/install-prompt.ts for ${version} and set
  INSTALL_PROMPT_VERSION. The tests fail until you do.
  Commit as "chore(release): prompt-area@${version}" and open a pull request.
  Merging it publishes to npm and creates the v${version} GitHub release.
`)
