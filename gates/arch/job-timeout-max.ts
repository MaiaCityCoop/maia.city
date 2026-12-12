// I-428, I-439: one workflow scan covers both G-87 (present) and G-132 (bounded).
// A reusable workflow sets its own job limits. GitHub otherwise defaults to six hours.
import { files, text } from './lib';

const DEFAULT_MINUTES = 360;
const DIR = '.github/workflows';
let max = 0;
for (const path of files(DIR)) {
	const f = path.slice(DIR.length + 1);
	if (!/^[^/]+\.ya?ml$/.test(f)) continue;
	const wf = Bun.YAML.parse(text(path)) as {
		jobs?: Record<string, { uses?: string; 'timeout-minutes'?: unknown }>;
	};
	for (const [name, job] of Object.entries(wf?.jobs ?? {})) {
		const t = job['timeout-minutes'];
		if (job.uses && t === undefined) continue;
		if (typeof t !== 'number' || !Number.isSafeInteger(t) || t <= 0) {
			console.error(`${f}: job ${name} has no valid timeout-minutes`);
			max = Math.max(max, DEFAULT_MINUTES);
			continue;
		}
		if (t > 30) console.error(`${f}: job ${name} allows ${t} minutes`);
		max = Math.max(max, t);
	}
}
console.log(max);
