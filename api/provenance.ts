// Live binds the served candidate and API bundle to the staged release archive.
// The main workflow attests that archive at the trusted runner commit.
import * as z from 'zod';
import { REPOSITORY, snapshotWorkflow } from './urls';

export const REPO = REPOSITORY;
export const WORKFLOW = '.github/workflows/' + snapshotWorkflow;
export const API: Record<'next' | 'live', string> = {
	next: 'https://br-wild-fog-bhxug8xx-api.compute.c-10.eu-central-1.aws.neon.tech',
	live: 'https://br-silent-hall-bh3dqkli-api.compute.c-10.eu-central-1.aws.neon.tech'
};

/** The in-toto statement inside an attestation (SLSA provenance v1), as far as it is read here. */
export const StatementSchema = z.object({
	subject: z.array(
		z.object({ name: z.string(), digest: z.object({ sha256: z.string().optional() }) })
	),
	predicate: z.object({
		buildDefinition: z.object({
			externalParameters: z.object({
				workflow: z.object({ ref: z.string(), repository: z.string(), path: z.string() })
			}),
			resolvedDependencies: z.array(
				z.object({
					uri: z.string().optional(),
					digest: z.object({ gitCommit: z.string().optional() })
				})
			)
		})
	})
});
export type Statement = z.infer<typeof StatementSchema>;
export type Health = { commit?: string | null; bundle?: string | null };

export type Evidence = { candidate: string; bundle: string; artifact: string; runner_sha: string };

/** Why the bundle an environment serves cannot be traced to its commit; empty when it can. */
export function verify(
	health: Health,
	statements: Statement[],
	branch: 'next' | 'live',
	evidence: Evidence | null
): string[] {
	if (!health.commit) return [`${branch} does not name the commit it serves`];
	if (!health.bundle) return [`${branch} does not name the bundle it serves`];
	if (!evidence) return [`${branch} lacks trusted release evidence`];
	if (health.commit !== evidence.candidate || health.bundle !== evidence.bundle)
		return [`${branch} health differs from release evidence`];
	const mine = statements.filter((s) =>
		s.subject.some((x) => x.digest.sha256 === evidence.artifact)
	);
	if (!mine.length) return [`no attestation for ${branch}'s archive sha256:${evidence.artifact}`];
	const why = (s: Statement) => {
		const b = s.predicate.buildDefinition;
		const w = b.externalParameters.workflow;
		const built = b.resolvedDependencies.find((d) => d.digest.gitCommit)?.digest.gitCommit;
		if (w.repository !== `https://github.com/${REPO}`) return `built in ${w.repository}`;
		if (w.path !== WORKFLOW) return `built by ${w.path}, not ${WORKFLOW}`;
		if (w.ref !== `refs/heads/main`) return `built on ${w.ref}, not refs/heads/main`;
		if (built !== evidence.runner_sha)
			return `built from ${built}, expected runner ${evidence.runner_sha}`;
		return null;
	};
	const reasons = mine.map(why);
	return reasons.includes(null)
		? []
		: [`${branch}'s archive sha256:${evidence.artifact}: ${reasons.join('; ')}`];
}
