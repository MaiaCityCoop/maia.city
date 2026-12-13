// Verify the checkout before trusting scanner results. Paths specify the inputs
// scanners need. They never select which checks run or authorize result reuse.
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { REPOSITORY } from '../api/urls';
import { trustedCheckout, verifyOrigin } from './actions';
import { gitBlobId } from '../api/gates/git-oid';
import { sourceHash, validMountPath, type Bound } from '../api/gates/snapshot';
import { testFile, verifySources } from './verify';

const oid = z.string().regex(/^(?!0{40}$)[a-f0-9]{40}$/);
const integration = z.strictObject({
	repository: z.literal(REPOSITORY),
	headRepository: z.literal(REPOSITORY),
	pr: z.number().int().positive(),
	base: oid,
	head: oid,
	merge: oid,
	tree: oid
});

// Offline diagnosis only. A reviewer supplies independent GitHub pins and a
// complete checkout with the PR refs already fetched. This cannot prove freshness upstream.
export function verifyIntegration(root: string, pins: unknown) {
	const { pr, base, head, merge, tree } = integration.parse(pins);
	if (new Set([base, head, merge, tree]).size !== 4) throw Error('Ambiguous integration pins');
	const git = trustedCheckout(root, merge);
	verifyOrigin(git, base);
	const actual = git(
		'for-each-ref',
		'--sort=refname',
		'--format=%(refname)%(symref) %(objecttype) %(objectname)',
		...integrationRefs(pr),
		'refs/replace'
	);
	const candidate = { pr, base, head, merge, tree };
	assertIntegrationEvidence(candidate, actual, git('cat-file', 'commit', merge));
	return candidate;
}

const integrationRefs = (pr: number) =>
	['main', `pr/${pr}/head`, `pr/${pr}/merge`].map((name) => 'refs/remotes/origin/' + name);

// Compare raw outputs so tag peeling, symbolic refs and duplicate parents cannot hide drift.
export function assertIntegrationEvidence(
	pins: ReturnType<typeof verifyIntegration>,
	actual: string,
	commit: string
) {
	const { pr, base, head, merge, tree } = pins;
	if (/^refs\/replace\//m.test(actual)) throw Error('Replaced integration object');
	const expected = integrationRefs(pr).map((ref, i) => `${ref} commit ${[base, head, merge][i]}`);
	if (actual !== expected.join('\n')) throw Error('Stale integration ref');
	const headers = commit.split('\n\n', 1)[0].split('\n');
	const ancestry = headers.filter((h) => /^(tree|parent)\b/.test(h));
	if (ancestry.join('\n') !== `tree ${tree}\nparent ${base}\nparent ${head}`)
		throw Error('Integration tree or parents differ from review');
}

// Empty roots and unrelated placeholders must not turn a missing scanner scope into a zero.
// Only require real inputs. The retired mods tree remains optional and static hosts assets.
const scopes = [
	'api/ops/**/*.ts',
	'api/routes/**/*.ts',
	'api/shared/**/*.ts',
	'src/**/*.ts',
	'src/**/*.svelte',
	'scripts/**/*.ts',
	'delivery/**/*.ts',
	'gates/**/*.ts',
	'db/**/*.sql',
	'test/**/*.ts',
	'static/**/*',
	'e2e/**/*.ts',
	'.github/actions/**/*.{yml,yaml}',
	'.github/workflows/*.{yml,yaml}',
	'api/tsconfig.json',
	'scripts/tsconfig.json',
	'neon.ts',
	'package.json',
	'bun.lock',
	'vite.config.ts',
	'playwright.config.ts'
];

// Only a deterministic violation in a proposed member is a composition conflict.
// A Git or filesystem error must still abort the lease.
export class InvalidTree extends Error {}

export function trackedTree(entries: string) {
	const files = new Map<string, string>();
	for (const entry of entries.split('\0').filter(Boolean)) {
		const tab = entry.indexOf('\t');
		const path = entry.slice(tab + 1);
		const metadata = entry.slice(0, tab);
		if (tab < 0 || !path || files.has(path)) throw Error('Invalid Git inventory');
		if (!/^100(?:644|755) blob [0-9a-f]{40}$/.test(metadata))
			throw new InvalidTree('Unsafe input ' + path);
		files.set(path, metadata);
	}
	requireScannerInputs([...files.keys()]);
	return files;
}

export function requireScannerInputs(paths: string[]) {
	const visible = paths.filter(
		(p) => !/(?:^|\/)(?:node_modules|\.[^/]+)(?:\/|$)/.test(p.replace(/^\.github\//, ''))
	);
	for (const scope of scopes) {
		const glob = new Bun.Glob(scope);
		if (
			!visible.some(
				(p) => glob.match(p) && !(scope.startsWith('api/') && /\.(?:test|d)\.ts$/.test(p))
			)
		)
			throw new InvalidTree('Missing scanner input ' + scope);
	}
}

// Bun discovers dot and underscore suites everywhere in the tree. The required
// browser job owns only actual Playwright suites under its configured testDir.
// Never rely on a comment, a type import or a directory name to opt a test out.
export const suiteName = /[._](test|spec)\.(?:[cm]?[jt]s|[jt]sx)$/;
export function suite(path: string, bytes: Uint8Array | (() => string)) {
	if (!suiteName.test(path)) return null;
	if (/^e2e\/.*\.(test|spec)\./.test(path)) {
		const loader = path.endsWith('tsx') ? 'tsx' : path.endsWith('ts') ? 'ts' : 'jsx';
		const source = typeof bytes === 'function' ? bytes() : bytes;
		const parser = new Bun.Transpiler({ loader });
		let scan: ReturnType<typeof parser.scan>;
		try {
			scan = parser.scan(source);
		} catch {
			throw new InvalidTree('Invalid browser suite ' + path);
		}
		const { imports } = scan;
		if (imports.some((i) => i.kind === 'import-statement' && i.path === '@playwright/test')) {
			if (imports.some((i) => i.path === 'bun:test'))
				throw new InvalidTree('Mixed test runners ' + path);
			return 'playwright';
		}
	}
	if (!validMountPath(path)) throw new InvalidTree('Invalid test mount ' + path);
	return 'bun';
}

export function checkout(
	ws: string,
	candidate: string,
	assigned?: Bound[],
	protectedChecks?: Bound[]
) {
	const root = realpathSync(ws);
	const git = (...args: string[]) =>
		execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
	if (!/^[a-f0-9]{40}$/.test(candidate) || git('rev-parse', 'HEAD').trim() !== candidate)
		throw Error('Wrong checkout');
	if (git('write-tree').trim() !== git('rev-parse', 'HEAD^{tree}').trim())
		throw Error('Index mismatch');
	const files = trackedTree(git('ls-tree', '-rz', 'HEAD'));
	const tests: Bound[] = [];
	for (const [path, metadata] of files) {
		const file = join(root, path);
		if (realpathSync(file) !== file || !statSync(file).isFile())
			throw Error('Unsafe input ' + path);
		const bytes = readFileSync(file);
		if (gitBlobId(bytes) !== metadata.slice(-40)) throw Error('Changed input ' + path);
		if (suite(path, bytes) === 'bun') tests.push(testFile(sourceHash(bytes), path));
	}
	if (!tests.length) throw Error('Empty test inventory');
	// A valid hash on disk alone is insufficient. Every assigned source belongs to the pinned tree.
	if (assigned || protectedChecks) {
		const checks = [...(assigned ?? []), ...(protectedChecks ?? [])];
		for (const { path } of checks) if (!files.has(path)) throw Error('Untracked source ' + path);
		verifySources(root, { checks });
	}
	if (assigned) {
		const keys = new Set(assigned.map((g) => g.key));
		for (const test of tests) if (!keys.has(test.key)) throw Error('Unassigned test ' + test.path);
	}
	return tests;
}
