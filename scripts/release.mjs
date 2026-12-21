// Cut a release in one command.
//
//   pnpm release <version> [--yes] [--dry-run]
//   pnpm release 0.4.0
//   pnpm release v1.0.0 --yes
//
// Bumps packages/prompt-area/package.json, commits it to main and pushes
// (needs admin bypass on main), then creates a GitHub Release whose tag points
// at that exact commit. The Release workflow (.github/workflows/release.yml)
// publishes prompt-area@<version> to npm from the tagged commit; it never
// pushes to main, so main can require CI.
//
// Requires a local checkout on main, clean, and equal to origin/main.
// This script never publishes to npm — the workflow does that.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout, argv, exit } from 'node:process'

const REPO = 'just-marketing/prompt-area'
const PKG_DIR = 'packages/prompt-area'

function sh(file, args, opts = {}) {
  // With { stdio: 'inherit' } execFileSync returns null — guard before trimming.
  const out = execFileSync(file, args, { encoding: 'utf8', ...opts })
  return out == null ? '' : String(out).trim()
}
function fail(msg) {
  console.error(`\n✖ ${msg}\n`)
  exit(1)
}

const args = argv.slice(2)
const flags = new Set(args.filter((a) => a.startsWith('-')))
const yes = flags.has('--yes') || flags.has('-y')
const dryRun = flags.has('--dry-run')
const raw = args.find((a) => !a.startsWith('-'))

if (!raw) fail('Usage: pnpm release <version> [--yes] [--dry-run]   (e.g. pnpm release 0.4.0)')

// Normalize: drop a leading v, coerce X.Y -> X.Y.0
let version = raw.replace(/^v/, '')
if (/^\d+\.\d+$/.test(version)) version += '.0'
if (!/^\d+\.\d+\.\d+([.-].+)?$/.test(version)) {
  fail(`'${raw}' is not a semver version. Try e.g. 0.4.0 or v1.0.0.`)
}
const tag = `v${version}`

// gh must be available and authenticated
try {
  sh('gh', ['auth', 'status'])
} catch {
  fail('GitHub CLI is not authenticated. Run: gh auth login')
}

// Refuse if the tag already exists on the remote
const existing = sh('git', [
  'ls-remote',
  '--tags',
  'origin',
  `refs/tags/${tag}`,
  `refs/tags/${version}`,
])
if (existing) fail(`A tag for ${version} already exists on origin. Pick a higher version.`)

// Context + a basic "must go up" guard against accidental downgrades
const pkgVersion = JSON.parse(readFileSync(`${PKG_DIR}/package.json`, 'utf8')).version
let npmVersion = null
try {
  npmVersion = sh('npm', ['view', 'prompt-area', 'version'])
} catch {
  /* not published yet */
}

const core = (v) => v.split('-')[0].split('.').map(Number)
function isHigher(a, b) {
  const [x, y] = [core(a), core(b)]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]
  return a.includes('-') ? false : b.includes('-') // equal core: release > prerelease
}
if (npmVersion && !isHigher(version, npmVersion) && !flags.has('--force')) {
  fail(`${version} is not higher than the published ${npmVersion}. Use --force to override.`)
}

console.log(`\n  release       ${tag}`)
console.log(`  npm current   ${npmVersion ?? 'unpublished'}`)
console.log(`  package.json  ${pkgVersion}`)
console.log(`  target        ${REPO} @ main`)
console.log(
  `\n  → commits package.json ${version} to main → creates GitHub release ${tag} on that commit → workflow publishes prompt-area@${version}\n`,
)

if (dryRun) {
  console.log('  (dry run — nothing committed, pushed or created)\n')
  exit(0)
}

// The version commit goes straight to main, so main must be exactly origin/main.
const branch = sh('git', ['rev-parse', '--abbrev-ref', 'HEAD'])
if (branch !== 'main') fail(`Releases are cut from main; you are on '${branch}'.`)
if (sh('git', ['status', '--porcelain'])) fail('Working tree is not clean. Commit or stash first.')
sh('git', ['fetch', 'origin', 'main'])
if (sh('git', ['rev-parse', 'HEAD']) !== sh('git', ['rev-parse', 'origin/main'])) {
  fail('Local main is not equal to origin/main. Pull (or push) first.')
}

if (!yes) {
  if (!stdin.isTTY) fail('Not a TTY; re-run with --yes to confirm non-interactively.')
  const rl = createInterface({ input: stdin, output: stdout })
  const ans = (await rl.question('  Continue? (y/N) ')).trim().toLowerCase()
  rl.close()
  if (ans !== 'y' && ans !== 'yes') {
    console.log('  Aborted.\n')
    exit(0)
  }
}

if (pkgVersion !== version) {
  sh('npm', ['version', version, '--no-git-tag-version'], { cwd: PKG_DIR })
  sh('git', ['add', `${PKG_DIR}/package.json`])
  sh('git', ['commit', '-m', `chore(release): prompt-area@${version}`], { stdio: 'inherit' })
  try {
    sh('git', ['push', 'origin', 'HEAD:main'], { stdio: 'inherit' })
  } catch {
    // Safe: local main was verified equal to origin/main above. Drop the bump
    // commit so a re-run does not trip the "local main == origin/main" guard.
    sh('git', ['reset', '--hard', 'origin/main'])
    fail(
      'Push to main was rejected. Pushing the version bump needs a repo admin (ruleset bypass on main). Local main was reset to origin/main; ask an admin to run the release.',
    )
  }
}
const sha = sh('git', ['rev-parse', 'HEAD'])

sh(
  'gh',
  ['release', 'create', tag, '--repo', REPO, '--target', sha, '--title', tag, '--generate-notes'],
  { stdio: 'inherit' },
)
console.log(`\n✓ Created release ${tag}. Track the publish:`)
console.log(`  https://github.com/${REPO}/actions/workflows/release.yml\n`)
