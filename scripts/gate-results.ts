import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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
	const m = new RegExp(`(?:^|\\s)${attr}="(\\d+)"`).exec(xml);
	return m ? Number(m[1]) : null;
};

/**
 * I-92: a test gate passes only on a completed run. A process that exits 0 before bun reports
 * (a preload or an imported module calling process.exit) leaves no report; a file whose tests are
 * all skipped passes nothing. So: exit 0, a report, no failures or errors, at least one test run,
 * and no skipped test unless the gate filters by name (filtered tests count as skipped).
 */
// A missing measurement must not trigger failure isolation. Only an ordinary
// assertion exit with a matching completed report can attribute a red to the file.
export function testValue(
	code: number,
	report: string | null,
	spec: { path: string; name?: string }
) {
	if (!report || (code !== 0 && code !== 1)) return null;
	const attrs = summary(report);
	const suite = /<testsuite\s+([^>]*)>/.exec(report)?.[1];
	if (!attrs || !suite || suitePath(suite) !== spec.path.replace(/^\.\//, '')) return null;
	const value = completed(attrs, !!spec.name);
	if (value === null || value !== completed(suite, !!spec.name)) return null;
	if (code === 1 && !count(attrs, 'failures') && !count(attrs, 'errors')) return null;
	return value;
}
const suitePath = (attrs: string) =>
	/(?:^|\s)file="([^"]+)"/.exec(attrs)?.[1]?.replace(/^\.\//, '');
function summary(xml: string) {
	if (!xml.trimEnd().endsWith('</testsuites>') || !xml.includes('</testsuite>')) return;
	const [root, duplicate] = xml.matchAll(/<testsuites\s+([^>]*)>/g);
	return duplicate ? undefined : root?.[1];
}
function completed(report: string, filtered: boolean) {
	const [tests, failures, skipped] = ['tests', 'failures', 'skipped'].map((a) => count(report, a));
	if (tests == null || failures == null || skipped == null || skipped > tests) return null;
	if (failures > 0 || (count(report, 'errors') ?? 0) > 0) return 0;
	if (!filtered && skipped > 0) return 0;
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
export function readSuites(report: string | null) {
	const suites = new Map<string, { value: number; ms: number }>();
	if (!report || completed(summary(report) ?? '', false) !== 1) return suites;
	for (const match of report.matchAll(/<testsuite\s+([^>]*)>/g)) {
		const attrs = match[1];
		const file = suitePath(attrs);
		if (!file) continue;
		const time = Number(/(?:^|\s)time="([\d.]+)"/.exec(attrs)?.[1] ?? 0);
		const value = suites.has(file) ? 0 : (completed(attrs, false) ?? 0);
		suites.set(file, { value, ms: Number.isFinite(time) ? Math.round(time * 1000) : 0 });
	}
	return suites;
}
/** The report bun wrote, or null when the run ended before it reported. */
export function readReport(files: TestFiles) {
	return existsSync(files.report) ? readFileSync(files.report, 'utf8') : null;
}

// One successful process emits one canonical nonnegative reading. Extra lines
// could otherwise let an error message or partial result masquerade as zero.
export function metricValue(code: number | null, stdout: string) {
	const text = stdout.trim();
	const value = Number(text);
	return code === 0 &&
		value >= 0 &&
		value <= Number.MAX_SAFE_INTEGER &&
		/^\d+(?:\.\d+)?$/.test(text) &&
		String(value) === text
		? value
		: Number.NaN;
}

// Report only source locations. Sandbox output can contain user-controlled
// strings, terminal controls and workflow commands.
export function failureSites(path: string, log: string) {
	const sites = new Set<string>();
	for (const tail of log.split(path + ':').slice(1)) {
		const match = /^(\d{1,7}:\d{1,6})\b/.exec(tail);
		if (match) sites.add(match[1]);
		if (sites.size === 5) break;
	}
	return [...sites];
}
