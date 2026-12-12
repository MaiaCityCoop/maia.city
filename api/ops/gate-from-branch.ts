// I-228: live proposes new versions of existing gates from the intent's own branch, so no gate
// source passes through a session. I-206's worker carried 81 sources (~430 KB) through the model as
// base64; here live reads the bytes itself, at a commit the claim holder names, through the forge.
import * as z from 'zod';
import { getForge, type Forge } from '../forge';
import { defHash, type GateDef } from '../gates';
import { D_DEF_ROW } from './gate-columns';
import { proposeOn, storeVersion } from './gate-changes';
import { editing, holderOf, intentKey, storeBlob } from './intents';
import { defineOp, OpError, type OpContext } from './registry';

type Active = GateDef & {
	id: string;
	name: string;
	title: string;
	description: string;
	def_hash: string;
};

/**
 * I-228: only the session holding the intent's live claim reads its branch, not merely one the
 * fence lets through (an unclaimed intent is editable by anyone).
 */
export async function heldRevision(ctx: OpContext, id: string) {
	const [row] = await ctx.db.query<{
		branch: string | null;
		pr_number: number | null;
		seq: string;
		token: number;
	}>(
		`SELECT i.branch,i.pr_number,i.seq::text as seq,c.token::int as token
 FROM intent i JOIN claim c ON c.intent_id=i.id
 WHERE i.id=$1 AND c.holder=$2 AND c.expires_at>clock_timestamp()`,
		[id, holderOf(ctx)]
	);
	if (!row)
		throw new OpError(
			403,
			'not_holder: claim the intent first (intent.claim); only its holder reads its branch'
		);
	if (!row.branch)
		throw new OpError(400, 'bad_input: the intent has no branch; set it with intent.update first');
	return { branch: row.branch, pr: row.pr_number, seq: row.seq, token: row.token };
}

export const heldBranch = async (ctx: OpContext, id: string) =>
	(await heldRevision(ctx, id)).branch;

type FromBranch = {
	proposed: { gate: string; name: string; path: string; def_hash: string; source_hash: string }[];
	skipped: { path: string; why: string }[];
};

/** I-228: each changed gates/ file at the commit becomes a new version of the gates it is the path of. */
async function fromBranch(
	ctx: OpContext,
	intent: string,
	forge: Required<Pick<Forge, 'compare' | 'raw'>>,
	commit: string
) {
	const out: FromBranch = { proposed: [], skipped: [] };
	const files = (await forge.compare('main', commit)).filter((f) => f.path.startsWith('gates/'));
	const active = await ctx.db.query<Active & { path: string }>(
		`SELECT g.id, 'G-' || g.seq AS name, g.title, g.description, d.spec->>'path' AS path, ${D_DEF_ROW}
		 FROM gate g JOIN gate_def d ON d.gate_id = g.id AND d.def_hash = g.def_hash
		 WHERE g.state = 'active' AND d.spec->>'path' = ANY($1::text[]) ORDER BY g.seq`,
		[files.map((f) => f.path)]
	);
	for (const f of files) {
		if (f.status === 'removed') {
			out.skipped.push({
				path: f.path,
				why: 'removed on the branch; retire its gate with gate.retire'
			});
			continue;
		}
		const gates = active.filter((g) => g.path === f.path);
		if (!gates.length) {
			out.skipped.push({
				path: f.path,
				why: 'no active gate measures it; a new gate goes through gate.define'
			});
			continue;
		}
		const bytes = await forge.raw(f.path, commit);
		const source_hash = await storeBlob(ctx, bytes, 'text/typescript');
		for (const g of gates) {
			const def = {
				runner: g.runner,
				spec: g.spec,
				rule: g.rule,
				tolerance: Number(g.tolerance),
				source_hash
			};
			const def_hash = defHash(def);
			if (def_hash === g.def_hash) {
				out.skipped.push({ path: f.path, why: 'unchanged' });
				continue;
			}
			await storeVersion(ctx, g.id, def, def_hash, g.title, g.description);
			await proposeOn(ctx, intent, g.id, def_hash);
			out.proposed.push({ gate: g.id, name: g.name, path: f.path, def_hash, source_hash });
		}
	}
	return out;
}

export const gateFromBranchOps = [
	defineOp({
		name: 'gate.from_branch',
		kind: 'mutation',
		description:
			"I-228: propose new versions of existing gates from the intent's own branch, so no source passes through the session. Live compares the intent's branch at commit (a full SHA you pushed, which must be in intent.branch's history) with main and, for every changed file under gates/ that an active gate's spec.path names, reads the file's bytes at that commit and proposes a new version of that gate on the intent: same runner, spec, rule and tolerance, the source stored by hash. Only the session holding the intent's claim may call it (not_holder). Answers proposed [{ gate, name, path, def_hash, source_hash }] (compare source_hash with blobHash of your local file) and skipped [{ path, why }] (unchanged, removed, or no gate: a new gate still goes through gate.define). Like gate.define, a version is measured on that intent's PR and applied by the judge at merge. no_forge where live cannot reach GitHub.",
		input: z.object({ intent: intentKey, commit: z.string().regex(/^[0-9a-f]{40}$/) }),
		run: (ctx, i) =>
			// I-289: fenced, the transaction spans the forge's reads: no claim lands meanwhile.
			editing(ctx, i.intent, async (ctx, id) => {
				const branch = await heldBranch(ctx, id);
				const forge = getForge();
				if (!forge?.history || !forge.compare || !forge.raw)
					throw new OpError(400, 'no_forge: live cannot read GitHub here');
				if (!(await forge.history(branch, 5)).includes(i.commit))
					throw new OpError(400, `bad_input: ${i.commit} is not on the intent's branch ${branch}`);
				const out = await fromBranch(ctx, id, { compare: forge.compare, raw: forge.raw }, i.commit);
				const [w] = await ctx.db.query<{ txid: string }>(
					`SELECT pg_current_xact_id()::text AS txid`
				);
				return { ...out, commit: i.commit, txid: w.txid };
			})
	})
];
