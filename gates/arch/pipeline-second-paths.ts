// The pipeline has one writer, one clock and one declaration of each fact: live (I-248, I-258).
// Counts what still runs or is declared beside it:
// - GitHub App tokens minted in workflows (every GitHub write goes through live's outbox, I-249);
// - schedules beyond one: workflow crons, plus Neon triggers beyond the actor engine's one tick;
// - scripts that re-export api code to run a second copy of a live pass;
// - files that read PR check rollups beyond one (one PR snapshot, pr_facts);
// - the repository name written out beyond its one declaration.
// Prints the sum; each finding goes to stderr. Target 0.
import { text as read, tracked } from './lib';

const files = tracked();
const code = files.filter((f) => /^(api|scripts|src)\//.test(f) && /\.(ts|svelte)$/.test(f));
let total = 0;
const add = (n: number, why: string) => {
	if (n > 0) console.error(`${n} ${why}`);
	total += n;
};

const workflows = files.filter((f) => /^\.github\/(workflows|actions)\/.*\.ya?ml$/.test(f));
let mints = 0;
let crons = 0;
for (const f of workflows) {
	const t = read(f);
	mints += (t.match(/uses:\s*actions\/create-github-app-token/g) ?? []).length;
	crons += (t.match(/^\s*-\s*cron:/gm) ?? []).length;
}
add(mints, 'GitHub App tokens minted in workflows: write through the outbox instead');
const neon = (read('neon.ts').match(/\bcron:\s*['"]/g) ?? []).length;
add(
	crons + Math.max(0, neon - 1),
	`schedules beyond one (${crons} workflow crons, ${neon} Neon triggers): make them actor timers on one tick`
);

const twins = code.filter(
	(f) =>
		f.startsWith('scripts/') && /export\s+(\*|\{[^}]*\})\s+from\s+['"]\.\.\/api\//.test(read(f))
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
