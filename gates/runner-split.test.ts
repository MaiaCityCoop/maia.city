// G-74. Manual main dispatch has a closed set of jobs. Candidate code never runs
// with reporting identity, even behind a push-only condition or inherited grants.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const main = "github.ref == 'refs/heads/main'";
const input = { type: 'string', required: true };
const inputs = { snapshot: input, candidate: input, manifest: input };
const read = { contents: 'read' };
const oidc = { ...read, 'id-token': 'write' };
const candidate = `\${{ inputs.candidate }}`;
// One assignment on eight runners. Each shard's artifact ID comes from its own job, so no other job's
// upload can stand in for it, and the report takes all eight or none.
const shards = [0, 1, 2, 3, 4, 5, 6, 7];
const evidence = `\${{ needs.measure.outputs.evidence }}`;
const others = shards
	.slice(1)
	.map((n) => `\${{ needs.measure.outputs.evidence_${n} }}`)
	.join(',');
const shard = `\${{ matrix.shard }}`;
const run = (phase: string) => ({ run: `bun --no-env-file runner/delivery/runner.ts ${phase}` });
const checkout = 'actions/checkout@v4';
const trusted = [
	{ uses: checkout, with: { path: 'runner', 'persist-credentials': false } },
	{ uses: './runner/.github/actions/snapshot-runner' }
];
const upload = (name: string, path: string) => ({
	uses: 'actions/upload-artifact@v4',
	with: { name, path, 'if-no-files-found': 'error' }
});
const hosted = { 'runs-on': 'ubuntu-24.04' };
const jobs = {
	plan: {
		...hosted,
		if: main,
		permissions: oidc,
		steps: [...trusted, run('plan'), upload('snapshot-plan', 'checks.json')]
	},
	quality: {
		if: main,
		permissions: read,
		uses: './.github/workflows/ci.yml',
		with: { candidate }
	},
	measure: {
		...hosted,
		if: main,
		needs: 'plan',
		strategy: { matrix: { shard: shards } },
		outputs: Object.fromEntries(
			shards.map((n) => [n ? `evidence_${n}` : 'evidence', `\${{ steps.shard.outputs.id_${n} }}`])
		),
		steps: [
			...trusted,
			{
				uses: checkout,
				with: { path: 'ws', ref: candidate, 'persist-credentials': false, 'fetch-depth': 2 }
			},
			{ uses: 'actions/download-artifact@v4', with: { name: 'snapshot-plan' } },
			{ ...run('measure'), env: { MAIA_GATE_SANDBOX: '1', SHARD: shard } },
			{
				id: 'evidence',
				...upload(
					`\${{ matrix.shard == 0 && 'snapshot-evidence' || format('snapshot-readings-{0}', matrix.shard) }}`,
					'evidence'
				)
			},
			{
				id: 'shard',
				run: 'echo "id_$SHARD=$EVIDENCE_ID" >> "$GITHUB_OUTPUT"',
				env: { SHARD: shard, EVIDENCE_ID: `\${{ steps.evidence.outputs.artifact-id }}` }
			}
		]
	},
	report: {
		...hosted,
		if: main,
		needs: ['measure', 'quality'],
		permissions: { ...oidc, attestations: 'write' },
		outputs: { recorded: `\${{ steps.submit.outputs.recorded }}` },
		steps: [
			...trusted,
			{
				env: { EVIDENCE_IDS: `${evidence},${others}` },
				run: '[[ "$EVIDENCE_IDS" =~ ^[1-9][0-9]*(,[1-9][0-9]*){7}$ ]]'
			},
			{
				uses: 'actions/download-artifact@v4',
				with: { 'artifact-ids': evidence, 'merge-multiple': true, path: 'evidence' }
			},
			{
				uses: 'actions/download-artifact@v4',
				with: { 'artifact-ids': others, path: 'shards' }
			},
			run('verify'),
			{
				uses: 'actions/attest-build-provenance@v2',
				with: { 'subject-path': 'evidence/release.tar' }
			},
			{ id: 'submit', ...run('report') }
		]
	},
	reject: {
		...hosted,
		if: `failure() && ${main} && needs.report.outputs.recorded != 'true'`,
		needs: ['plan', 'measure', 'quality', 'report'],
		permissions: oidc,
		// I-484: GitHub's own word on the quality job; only 'failure' makes the snapshot red.
		steps: [...trusted, run(`reject \${{ needs.quality.result }}`)]
	}
};
type Step = { name?: string } & Record<string, unknown>;
type Job = { steps?: Step[] } & Record<string, unknown>;
type Workflow = {
	name?: string;
	on: Record<string, unknown>;
	permissions: unknown;
	jobs: Record<string, Job>;
};
const wf = Bun.YAML.parse(
	readFileSync('.github/workflows/verify-snapshot.yml', 'utf8')
) as Workflow;

// Ignore presentation and job limits. Check every executable step, permission,
// condition and dependency together, including inherited authority and action inputs.
function safe({ name, on, jobs: actual, ...settings }: Workflow) {
	const env = {
		SNAPSHOT: `\${{ inputs.snapshot }}`,
		CANDIDATE: candidate,
		MANIFEST: `\${{ inputs.manifest }}`
	};
	if (
		!isDeepStrictEqual(on, { workflow_dispatch: { inputs } }) ||
		!isDeepStrictEqual(settings, { permissions: read, env })
	)
		return false;
	const normalized = Object.fromEntries(
		Object.entries(actual).map(([name, job]) => {
			const { 'timeout-minutes': timeout, steps, ...body } = job;
			if (steps) body.steps = steps.map(({ name: title, ...step }) => step);
			return [name, body];
		})
	);
	return isDeepStrictEqual(normalized, jobs);
}

test('only trusted main jobs can get reporting identity and only measure touches the candidate', () => {
	expect(safe(wf)).toBe(true);
});

test('candidate execution with reporting authority is forbidden regardless of event or condition', () => {
	const refuse = (patch: Record<string, unknown>) => expect(safe({ ...wf, ...patch })).toBe(false);
	const change = (job: string, patch: Job) =>
		refuse({ jobs: { ...wf.jobs, [job]: { ...wf.jobs[job], ...patch } } });
	refuse({
		on: { workflow_dispatch: { inputs: { ...inputs, candidate: { ...input, required: false } } } }
	});
	for (const event of ['push', 'pull_request', 'pull_request_target', 'merge_group'])
		refuse({ on: { ...wf.on, [event]: {} } });
	for (const permissions of ['write-all', oidc]) {
		refuse({ permissions });
		for (const job of ['measure', 'quality']) change(job, { permissions });
	}
	for (const condition of [
		"github.event_name == 'pull_request'",
		"github.event_name == 'push' || github.event_name == 'pull_request'",
		`\${{ github.event_name == 'push' || github.event_name == 'merge_group' }}`,
		"github.event_name != 'push'",
		"!(github.event_name == 'push')",
		"always() || github.event_name == 'push'",
		"contains('push', github.event_name)",
		"github.event_name == 'push' &&& x",
		"github.event_name == 'push'",
		"always() && github.event_name == 'push' && needs.x.result == 'success'",
		"github.event_name == 'push' || (github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main')",
		`\${{ github.event_name == 'PUSH' }}`
	]) {
		change('measure', { if: condition });
		change('measure', { if: condition, permissions: oidc });
	}
	for (const step of [
		{ run: 'cd ws && bun test' },
		{ 'working-directory': 'ws', run: 'bun test' },
		{ uses: checkout, with: { path: 'runner', ref: candidate } },
		{ uses: checkout, with: { path: 'runner', repository: 'other/repo' } },
		{ uses: './ws/action' }
	]) {
		for (const name of ['plan', 'report', 'reject'])
			change(name, { steps: [...wf.jobs[name].steps!, step] });
	}
	change('quality', { secrets: 'inherit' });
	change('measure', { 'runs-on': 'self-hosted' });
	change('measure', { strategy: { matrix: { shard: shards.slice(1) } } });
	change('measure', { strategy: { 'fail-fast': false, matrix: { shard: shards } } });
	refuse({ defaults: { run: { 'working-directory': 'ws' } } });
	refuse({ jobs: { ...wf.jobs, extra: wf.jobs.plan } });
	change('report', { steps: [...wf.jobs.report.steps!].reverse() });
	change('report', { needs: ['measure'] });
	change('report', { outputs: { recorded: 'true' } });
	change('reject', { if: main });
	change('reject', { needs: ['plan'] });
	for (const job of ['plan', 'measure', 'report', 'reject']) {
		const steps = wf.jobs[job].steps!;
		for (const removed of steps) change(job, { steps: steps.filter((s) => s !== removed) });
	}
});

test('only strict finite keyed readings reach the verifier, never a caller verdict or claimed sandbox state', async () => {
	const { report } = await import('../api/ops/snapshot');
	const key = '1'.repeat(64);
	const submit = (reading: object) =>
		report.safeParse({
			snapshot: '1',
			manifest: key,
			candidate: '1'.repeat(40),
			bundle: key,
			readings: [reading]
		}).success;
	expect(submit({ key, value: 1 })).toBe(true);
	for (const invalid of [
		{ key, value: NaN },
		{ key, value: Infinity },
		{ key, value: '1' },
		{ key: 'stale', value: 1 },
		{ key, value: 1, sandboxed: true },
		{ key, value: 1, pass: true },
		{ value: 1 }
	])
		expect(submit(invalid)).toBe(false);
});
