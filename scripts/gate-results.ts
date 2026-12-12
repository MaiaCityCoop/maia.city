import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// I-53: what the measuring job hands the reporting job. It keeps one finite value per gate that the
// judge's fresh plan names, under the planned version, and drops everything else. I-322: and the
// manifest main's runner traced (strace outside the sandbox, I-306), in the one shape the judge takes.
// I-380: and only a result that ran in the sandbox: one measured without it is dropped, so the judge
// sees that gate as not measured.
export type Planned = { gate_id: string; def_hash: string };
export type Result = Planned & {
	value: number;
	ms: number;
	log: string;
	/** I-239: what the run read. I-322: the measuring job's too; the judge keeps only its hash. */
	inputs?: { files: string[] };
	/** I-380: main's runner ran it in the sandbox (I-306); only such a result is reported. */
	sandboxed: boolean;
};

/** I-322: a manifest as the judge's report takes it, or nothing: the reporter passes no other shape. */
function manifest(inputs: unknown): { files: string[] } | undefined {
	const files = (inputs as { files?: unknown } | null)?.files;
	if (!Array.isArray(files) || files.length > 20_000) return undefined;
	const ok = files.every((f) => typeof f === 'string' && /^[fdp]:[^\0]{1,1024}$/.test(f));
	return ok ? { files: [...files] } : undefined;
}

export function acceptResults<P extends Planned>(plan: P[], results: Result[]) {
	const wanted = new Set(plan.map((g) => `${g.gate_id} ${g.def_hash}`));
	const seen = new Set<string>();
	const kept: Result[] = [];
	for (const r of Array.isArray(results) ? results : []) {
		const key = `${r?.gate_id} ${r?.def_hash}`;
		if (!wanted.has(key) || seen.has(r.gate_id) || !Number.isFinite(r.value)) continue;
		if (r.sandboxed !== true) continue;
		seen.add(r.gate_id);
		kept.push({
			gate_id: r.gate_id,
			def_hash: r.def_hash,
			value: r.value,
			ms: Number.isInteger(r.ms) && r.ms >= 0 ? r.ms : 0,
			log: String(r.log ?? '').slice(-1024 * 1024),
			sandboxed: true,
			...(manifest(r.inputs) ? { inputs: manifest(r.inputs) } : {})
		});
	}
	return kept;
}

/** Every gate run ends by itself after this long (the process is killed). */
export const GATE_TIMEOUT_MS = 60_000;

/** I-92: the files a test gate's run needs, outside the workspace the PR controls. */
export type TestFiles = { config: string; report: string };

/** An empty bunfig, so the workspace's own (preloads, coverage, anything) is never loaded. */
export function testFiles(): TestFiles {
	const dir = mkdtempSync(join(tmpdir(), 'maia-gate-'));
	const config = join(dir, 'bunfig.toml');
	writeFileSync(config, '');
	return { config, report: join(dir, 'report.xml') };
}

/**
 * How a test gate runs. bun's own per-test and hook limit is 5 s: with gates measured side by
 * side (I-66), a test that boots a local database in beforeAll can take longer and failed as
 * '(unnamed)' on main (2026-12-07). The gate's limit is the process's 60 s, not bun's 5 s.
 * I-92: bun reads the runner's empty config instead of the workspace's bunfig, and writes a
 * JUnit report the value is read from: the exit code alone proves nothing.
 */
export function testCommand(spec: { path: string; name?: string }, files: TestFiles) {
	return [...sharedCommand([spec.path], files), ...(spec.name ? ['-t', spec.name] : [])];
}

const count = (xml: string, attr: string) => {
	const m = new RegExp(`<testsuites\\b[^>]*\\s${attr}="(\\d+)"`).exec(xml);
	return m ? Number(m[1]) : null;
};

/**
 * I-92: a test gate passes only on a completed run. A process that exits 0 before bun reports
 * (a preload or an imported module calling process.exit) leaves no report; a file whose tests are
 * all skipped passes nothing. So: exit 0, a report, no failures or errors, at least one test run,
 * and no skipped test unless the gate filters by name (filtered tests count as skipped).
 */
export function testValue(code: number, report: string | null, spec: { name?: string }) {
	if (code !== 0 || !report) return 0;
	const [tests, failures, skipped] = ['tests', 'failures', 'skipped'].map((a) => count(report, a));
	if (tests == null || failures == null || skipped == null) return 0;
	if (failures > 0 || (count(report, 'errors') ?? 0) > 0) return 0;
	if (!spec.name && skipped > 0) return 0;
	return tests - skipped >= 1 ? 1 : 0;
}

/** One process that runs many test gates has its own limit; each test in it keeps its 60 s. */
export const SHARED_TIMEOUT_MS = 10 * 60_000;
const fromHere = (path: string) => (/^\.{0,2}\//.test(path) ? path : `./${path}`);
/**
 * How many test gates run in one process: the same clean config, limit and JUnit report as one
 * gate's run (testCommand), with every file named from ./ so bun scans no directory for it.
 */
export function sharedCommand(paths: string[], files: TestFiles) {
	return [
		'bun',
		`--config=${files.config}`,
		'test',
		'--timeout',
		String(GATE_TIMEOUT_MS),
		'--reporter=junit',
		`--reporter-outfile=${files.report}`,
		...paths.map(fromHere)
	];
}
/**
 * One file's value in a shared run's report, by testValue's rule for that file alone: its own
 * suite, at least one test run, no failure, error or skipped test. A file with no suite in the
 * report did not complete, so it is 0; ms is the suite's own time.
 */
export function suiteValue(report: string | null, path: string) {
	const file = path.replace(/^\.\//, '');
	const suite = (report ?? '')
		.split('<testsuite ')
		.slice(1)
		.map((s) => s.slice(0, s.indexOf('>')))
		.find((s) =>
			new RegExp(`\\sfile="${file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(` ${s}`)
		);
	if (!suite) return { value: 0, ms: 0 };
	const n = (attr: string) => {
		const m = new RegExp(`(?:^|\\s)${attr}="([\\d.]+)"`).exec(suite);
		return m ? Number(m[1]) : null;
	};
	const [tests, failures, skipped] = [n('tests'), n('failures'), n('skipped')];
	const clean =
		tests != null && failures === 0 && skipped === 0 && (n('errors') ?? 0) === 0 && tests >= 1;
	return { value: clean ? 1 : 0, ms: Math.round((n('time') ?? 0) * 1000) };
}
/** The report bun wrote, or null when the run ended before it reported. */
export function readReport(files: TestFiles) {
	return existsSync(files.report) ? readFileSync(files.report, 'utf8') : null;
}
