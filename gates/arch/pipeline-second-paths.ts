// The pipeline has one writer, one clock and one declaration of each fact: live (I-248, I-258).
// Counts what still runs or is declared beside it:
// - GitHub App tokens minted in workflows (every GitHub write goes through live's outbox, I-249);
// - schedules beyond one: workflow crons, plus Neon triggers beyond the actor engine's one tick;
// - scripts or delivery tools that re-export api code to run a second copy of a live pass;
// - files that read PR check rollups beyond one (one PR snapshot, pr_facts);
// - the repository name written out beyond its one declaration.
// Prints the sum; each finding goes to stderr. Target 0.
import { files as inputs, code as source, text as read } from './lib';

const files = inputs(
	'.github/workflows',
	'.github/actions',
	'api',
	'scripts',
	'src',
	'delivery',
	'neon.ts'
);
const code = files.filter(
	(f) => /^(api|scripts|src|delivery)\//.test(f) && /\.(?:[cm]?[jt]sx?|svelte)$/.test(f)
);
let total = 0;
const add = (n: number, why: string) => {
	if (n > 0) console.error(`${n} ${why}`);
	total += n;
};

const workflows = files.filter((f) => /^\.github\/(workflows|actions)\/.*\.ya?ml$/.test(f));
type Step = { uses?: string };
type Workflow = {
	on?: { schedule?: unknown };
	runs?: { steps?: Step[] };
	jobs?: Record<string, Step & { steps?: Step[] }>;
};
let crons = 0;
for (const f of workflows) {
	const wf = Bun.YAML.parse(read(f)) as Workflow;
	const schedule = wf?.on?.schedule;
	if (schedule !== undefined) crons += Array.isArray(schedule) ? Math.max(1, schedule.length) : 1;
	const steps = [
		...Object.values(wf?.jobs ?? {}).flatMap((job) => [job, ...(job.steps ?? [])]),
		...(wf?.runs?.steps ?? [])
	];
	add(
		steps.filter((s) => /^actions\/create-github-app-token(?:@|$)/i.test(s.uses ?? '')).length,
		`GitHub App tokens minted in ${f}: write through the outbox instead`
	);
}
// Count declarations in the source table and literal triggers in the config,
// never the single job.cron projection. Do not execute code from the checkout.
const config = source(read('neon.ts'));
const jobs = files.includes('api/jobs.ts') ? source(read('api/jobs.ts')) : '';
if (!jobs && /from\s*['"]\.\/api\/jobs['"]/.test(config))
	throw Error('Missing tracked api/jobs.ts');
const declarations = (text: string) => (text.match(/(?:\bcron|['"]cron['"])\s*:/g) ?? []).length;
const neon = declarations(jobs) + declarations(config.replace(/\bcron\s*:\s*job\.cron\b/, ''));
add(
	crons + Math.max(0, neon - 1),
	`schedules beyond one (${crons} workflow crons, ${neon} Neon triggers): make them actor timers on one tick`
);

const twins = code.filter(
	(f) =>
		/^(scripts|delivery)\//.test(f) &&
		/export\s+(\*|\{[^}]*\})\s+from\s+['"](?:\.\.\/)+api\//.test(read(f))
);
add(twins.length, `scripts re-exporting api code (${twins.join(', ')}): call live instead`);

const rollups = code.filter((f) => /statusCheckRollup|check-runs\?/.test(read(f)));
add(
	Math.max(0, rollups.length - 1),
	`files reading PR checks beyond one (${rollups.join(', ')}): one PR snapshot`
);

const repo = code.reduce(
	(n, f) => n + (read(f).match(/['"`]MaiaCityCoop\/maia\.city['"`]/g) ?? []).length,
	0
);
add(Math.max(0, repo - 1), 'repository names written out beyond one declaration');

console.log(total);
