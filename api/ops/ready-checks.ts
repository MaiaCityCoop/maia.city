// I-462: what live looks at before it accepts READY: the commit is the open pull request's, it meets
// the verified base without a conflict, and it changes no file the delivery would refuse because the
// tool on main holds another version of it. Reads GitHub only, and says what is missing in words.
import type { PrFacts } from '../forge';
import { commandInputs, pinned, resolution, travelling } from '../gates';
import { conflicting, MOST_FILES, type Changed } from '../patches';
import { keepPr } from './github-events';
import { OpError, type OpContext } from './registry';

type Asked = { pr: number; branch: string; head: string };
const named = (files: string[]) =>
	files.slice(0, 8).join(', ') + (files.length > 8 ? ` and ${files.length - 8} more` : '');

function ofPull(facts: PrFacts | undefined, { pr, branch, head }: Asked): string[] {
	if (!facts || facts.closed) return [`pull request #${pr} is not open`];
	if (facts.draft) return [`pull request #${pr} is still a draft`];
	if (facts.changes_requested) return [`someone asked for changes on pull request #${pr}`];
	if (!facts.open) return [`pull request #${pr} is not open into main`];
	if (facts.open.branch !== branch) return [`pull request #${pr} is not of the branch ${branch}`];
	if (facts.open.head !== head)
		return [`the branch is at ${facts.open.head.slice(0, 8)}, not at ${head.slice(0, 8)}`];
	return [];
}

type Stream = { verified: string; runner: string; checks: string[]; metrics: string[] };

/** The bytes of a file at a commit, as text. Null: the commit does not have it. */
async function at(ctx: OpContext, path: string, sha: string) {
	try {
		return Buffer.from(await ctx.ports.forge!.raw(path, sha)).toString('latin1');
	} catch (e) {
		if (e instanceof Error && /: 404\b/.test(e.message)) return null;
		throw e;
	}
}

/** The changed files the delivery compares with the tool on main, and finds different. */
async function heldByTool(ctx: OpContext, files: Changed[], head: string, s: Stream) {
	const inputs = commandInputs(s.checks);
	const paths = files.flatMap((f) => (f.previous ? [f.path, f.previous] : [f.path]));
	// A measure the intent itself proposes travels with it (I-467). Composition checks its exact bytes.
	const own = new Set(s.metrics.filter((p) => travelling(p, 'metric')));
	const asked = [...new Set(paths)].filter((p) => (pinned(p) && !own.has(p)) || inputs.has(p));
	// A change of this many held files is a change of the tool itself. Do not read them one by one.
	if (asked.length > 40) return asked;
	const differs = async (path: string) => {
		const [mine, tool] = await Promise.all([at(ctx, path, head), at(ctx, path, s.runner)]);
		if (mine === tool) return false;
		if (path !== 'package.json' || mine === null || tool === null) return true;
		const resolved = resolution(mine);
		return !resolved || resolved !== resolution(tool);
	};
	const found: string[] = [];
	for (let n = 0; n < asked.length; n += 8) {
		const batch = asked.slice(n, n + 8);
		const same = await Promise.all(batch.map(differs));
		found.push(...batch.filter((_, k) => same[k]));
	}
	return found;
}

/** Everything the builder still has to mend. */
export async function readyChecks(ctx: OpContext, asked: Asked): Promise<string[]> {
	const forge = ctx.ports.forge;
	if (!forge) throw new OpError(400, 'no_forge');
	const [stream] = await ctx.db.query<Stream>(
		`SELECT s.verified, s.runner, coalesce((SELECT array_agg(o.location) FROM delivery.policy p
		  JOIN delivery.obligation o ON o.key = ANY(p.required) WHERE p.digest = s.policy), '{}') AS checks,
		  coalesce((SELECT array_agg(d.spec->>'path') FROM intent i JOIN gate_change c ON c.intent_id = i.id AND c.applied_at IS NULL
		   JOIN gate_def d ON d.gate_id = c.gate_id AND d.def_hash = c.def_hash AND d.runner = 'metric'
		   WHERE i.pr_number = $1), '{}') AS metrics
		 FROM delivery.stream s`,
		[asked.pr]
	);
	if (!stream) throw new OpError(400, 'not_ready: live has no verified base yet');
	const unread = () => {
		throw new OpError(
			400,
			'not_read: GitHub did not answer. Nothing was recorded, say READY again'
		);
	};
	const facts = await forge.pulls([asked.pr], true).catch(unread);
	const now = facts[asked.pr];
	if (now) await keepPr(ctx, asked.pr, now.open?.head ?? null, now);
	const missing = ofPull(now, asked);
	if (missing.length) return missing;
	const [mine, theirs] = await Promise.all([
		forge.compare(stream.verified, asked.head),
		forge.compare(asked.head, stream.verified)
	]).catch(unread);
	const base = stream.verified.slice(0, 8);
	if (!mine.length) return [`nothing changed against the verified base ${base}`];
	if (mine.length >= MOST_FILES || theirs.length >= MOST_FILES)
		missing.push(`too many files differ from the verified base ${base}: merge it into the branch`);
	const met = conflicting(mine, theirs);
	if (met.length)
		missing.push(`conflicts with the verified base ${base} in ${named(met)}: merge it`);
	const held = await heldByTool(ctx, mine, asked.head, stream).catch(unread);
	if (held.length)
		missing.push(
			`the delivery would refuse it, the tool on main holds another version of ${named(held)}`
		);
	return missing;
}
