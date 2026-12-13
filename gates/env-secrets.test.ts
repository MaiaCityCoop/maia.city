import { sampleRuntime } from '../test/helpers/deploy-host';
import { expect, test } from 'bun:test';
import { misplacedReads, workflows } from '../scripts/env-secrets';

test("the repository's workflows read the per-environment keys only in environment jobs", () => {
	const all = workflows();
	expect(all.flatMap(({ file, flow }) => misplacedReads(file, flow))).toEqual([]);
	expect(all.some((w) => w.file === 'deploy.yml')).toBe(false);
	for (const target of ['live', 'next'] as const) {
		const env = sampleRuntime(target);
		for (const name of ['POLAR_API_KEY', 'POSTMARK_SERVER_TOKEN'])
			expect(env[name]).toBe(target + '-test-' + name);
	}
});

test('each kind of misplaced read is caught', () => {
	expect(
		misplacedReads('top.yml', { env: { POLAR_API_KEY: '${{ secrets.POLAR_API_KEY }}' } })
	).toEqual(['top.yml: workflow-level env reads POLAR_API_KEY']);
	expect(
		misplacedReads('job.yml', {
			jobs: { sync: { env: { K: '${{ secrets.POSTMARK_MAIL_KEY }}' } } }
		})
	).toEqual(['job.yml: job sync reads POSTMARK_MAIL_KEY outside an environment']);
	const ternary = "${{ github.ref_name == 'next' && secrets.POLAR_API_KEY || '' }}";
	expect(
		misplacedReads('ternary.yml', { jobs: { d: { environment: 'next', env: { K: ternary } } } })
	).toEqual([`ternary.yml: job d reads POLAR_API_KEY through an expression: ${ternary}`]);
	expect(
		misplacedReads('ok.yml', {
			jobs: { d: { environment: 'live', steps: [{ env: { K: '${{ secrets.POLAR_API_KEY }}' } }] } }
		})
	).toEqual([]);
});
