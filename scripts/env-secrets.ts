// Keys whose value differs between next and live are GitHub environment secrets, read only
// where an environment decides them: inside a job that runs in an environment, never in a
// workflow-level env (only the repo copy is there), and plainly, with no branch ternary picking
// between values. Every other secret stays a repo secret (Samuel, 2026-12-08).
//   bun scripts/env-secrets.ts   prints each misplaced read and exits 1 if there is one
import { readdirSync, readFileSync } from 'node:fs';

export const PER_ENVIRONMENT = ['POLAR_API_KEY', 'POSTMARK_MAIL_KEY'] as const;

type Node = unknown;
type Workflow = {
	env?: Node;
	jobs?: Record<string, { environment?: unknown } & Record<string, Node>>;
};

/** Every string under node that reads secrets.<key>. */
function reads(node: Node, key: string): string[] {
	if (typeof node === 'string') return node.includes(`secrets.${key}`) ? [node] : [];
	if (!node || typeof node !== 'object') return [];
	return Object.values(node).flatMap((v) => reads(v, key));
}

/** What is wrong with how one workflow reads the per-environment keys; empty when nothing is. */
export function misplacedReads(file: string, flow: Workflow): string[] {
	const wrong: string[] = [];
	for (const key of PER_ENVIRONMENT) {
		if (reads(flow.env, key).length) wrong.push(`${file}: workflow-level env reads ${key}`);
		for (const [name, job] of Object.entries(flow.jobs ?? {})) {
			const found = reads(job, key);
			if (found.length && !job.environment)
				wrong.push(`${file}: job ${name} reads ${key} outside an environment`);
			for (const value of found.filter((v) => v !== `\${{ secrets.${key} }}`))
				wrong.push(`${file}: job ${name} reads ${key} through an expression: ${value}`);
		}
	}
	return wrong;
}

/** Every workflow in the directory, parsed. */
export function workflows(dir = '.github/workflows') {
	return readdirSync(dir)
		.filter((f) => /\.ya?ml$/.test(f))
		.map((file) => ({
			file,
			flow: Bun.YAML.parse(readFileSync(`${dir}/${file}`, 'utf8')) as Workflow
		}));
}

if (import.meta.main) {
	const wrong = workflows().flatMap(({ file, flow }) => misplacedReads(file, flow));
	for (const w of wrong) console.error(w);
	process.exit(wrong.length ? 1 : 0);
}
