// Which files a delivery compares with the tool on main, byte for byte. The delivery applies it to
// Git trees (delivery/support.ts). Live applies it to the files of a pull request before a review is
// spent on them (I-462, api/ops/ready-checks.ts). Pure, so both read this one rule.
import { posix } from 'node:path';

const { dirname, join } = posix;

export const suiteName = /[._](test|spec)\.(?:[cm]?[jt]s|[jt]sx)$/;

const config = ['tsconfig.json', 'bunfig.toml', 'package.json'];
const extensions = [
	'',
	'.ts',
	'.tsx',
	'.js',
	'.jsx',
	'.mjs',
	'.cjs',
	'.mts',
	'.cts',
	'.json',
	'.node'
];
const lone = ['bun.lock', '.npmrc', 'playwright.config.ts', 'biome.jsonc', 'api/tsconfig.json'];
/** Pin command resolution independently of whatever the candidate imports. checks: their paths. */
export function commandInputs(checks: string[]) {
	const paths = new Set(lone);
	for (const name of [
		'golden',
		'ci-lanes',
		'pool',
		'lean',
		'lean-access',
		'tlc',
		'check-neon-config',
		'build-fn',
		'bundle-smoke'
	]) {
		const stem = join('scripts', name);
		for (const candidate of [stem, join(stem, 'index')])
			for (const ext of extensions) paths.add(candidate + ext);
		for (const file of config) paths.add(join(stem, file));
	}
	for (const file of config) paths.add(join('scripts', file));
	for (const path of checks) {
		for (let dir = dirname(path); ; dir = dirname(dir)) {
			for (const name of config) paths.add(join(dir, name));
			if (dir === '.') break;
		}
	}
	return paths;
}

// G-413 builds Ladder.Access in its nearest Lake package. Protect package selection,
// compiled inputs and the proof entry points. G-388 checks regenerated AccessData.
const proofInputs =
	/^lean\/(?:.*\/)?(?:lakefile\.(?:lean|toml)|lake-manifest\.json|lean-toolchain|\.lake\/.*|.*\.[oi]lean|(?:AccessSpec|Ladder|Main|Rule)\.lean)$/;

/**
 * I-467: the judge. One rule decides what belongs here: the code that itself derives, compares,
 * verifies or words what is judged, signed or shown to the signer, and the tests that hold it to
 * that. Code that only carries it (routes, the queue, configuration, the database adapter) ships
 * like any other, because those pinned tests run against it and fail when it carries wrongly.
 * The judge changes through a reviewed merge to main and the tool's own signature, never together
 * with what it judges.
 */
const judge = new RegExp(
	'^(?:' +
		[
			'delivery/',
			'\\.github/',
			'models/',
			'api/gates/',
			'api/(?:ci|review-proof|forge|audience)\\.ts$',
			'api/ops/(?:(?:snapshot|policy|release|gate)[\\w-]*|gates|admission|submission|ready[\\w-]*|reviews?|delivery|passkey|deploy-review|intent-edit|tx|registry|run)\\.ts$',
			'src/lib/(?:Sign\\w+\\.svelte|(?:release|policy|check)-card\\.ts)$',
			'scripts/(?:gate-[\\w-]+|check-auth|live-call)\\.ts$',
			'gates/(?:test-forgery|verdict-writers)\\.ts$',
			'(?:test|gates)/(?:snapshot|policy|release|checks-travel|judge|runner|pipeline-model|promote|own-version|required-checks|sign-button|security-signer|self-drive|gate-)[\\w-]*\\.test\\.ts$'
		].join('|') +
		')'
);

// deploy.ts requires exact runner copies of the Neon config and entire database tree.
// Refuse additions as well as edits and removals before any member can advance Live.
// Compare the entire browser harness and non-suite test inputs by Git mode and blob.
// This also covers computed imports, fixtures and the server started by Playwright.
// Standalone Bun suites enter the measured inventory through checkout instead.
export function pinned(path: string) {
	return (
		judge.test(path) ||
		proofInputs.test(path) ||
		path === 'neon.ts' ||
		path === 'api/jobs.ts' ||
		path.startsWith('db/') ||
		path.startsWith('e2e/') ||
		path.startsWith('test/golden/') ||
		((path.startsWith('test/') || path.startsWith('gates/')) && !suiteName.test(path)) ||
		path.split('/').includes('node_modules')
	);
}

/**
 * A declared metric is only itself, so it may differ from the tool's copy while a proposal names its
 * exact bytes. No part of the judge travels, whatever a proposal calls it.
 */
export const travelling = (path: string, runner: string) =>
	runner === 'metric' && /^(?:gates|test)\//.test(path) && !judge.test(path);

const fields = [
	'trustedDependencies',
	'name',
	'type',
	'exports',
	'imports',
	'main',
	'module',
	'browser',
	'workspaces',
	'overrides',
	'resolutions',
	'patchedDependencies',
	'dependencies',
	'devDependencies',
	'peerDependencies',
	'optionalDependencies'
];
/**
 * The package scripts a delivery runs on a candidate, with the hooks Bun runs around them. They are
 * held to the tool on main; any other script is the candidate's own. Every CI lane is one of them
 * (test/snapshot-support.test.ts).
 */
const COMMANDS = new Set(
	[
		'lint',
		'typecheck',
		'build',
		'check:neon',
		'test',
		'test:bundle',
		'ci:lanes',
		'model',
		'proofs',
		'test:e2e',
		'build:e2e',
		'build:fn',
		'install',
		'prepare'
	].flatMap((name) => [name, `pre${name}`, `post${name}`])
);
/** What of a package.json decides how packages and those commands resolve. Null: not readable. */
export function resolution(text: string) {
	let pkg: Record<string, unknown>;
	try {
		pkg = JSON.parse(text);
	} catch {
		return null;
	}
	if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) return null;
	const scripts = pkg.scripts === undefined ? {} : pkg.scripts;
	if (!scripts || typeof scripts !== 'object' || Array.isArray(scripts)) return null;
	return JSON.stringify([
		fields.map((key) => [key, pkg[key] ?? null]),
		Object.entries(scripts)
			.filter(([key]) => COMMANDS.has(key))
			.sort(([a], [b]) => a.localeCompare(b))
	]);
}
