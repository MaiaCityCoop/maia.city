// I-228: live proposes new versions of existing gates from the intent's own branch, so no gate
// source passes through a session. I-206's worker carried 81 sources (~430 KB) through the model as
// base64; here live reads the bytes itself, at a commit the claim holder names, through the forge.
import * as z from 'zod';
import { defHash, validMountPath, type GateDef } from '../gates';
import { RUNNABLE } from './open-work';
import { changesOf, propose, storeVersion } from './gate-changes';
import { intentKey, intentId, editing, holderOf } from './intent-edit';
import { blobHash, storeBlob } from './blob-store';
import { defineOp, OpError, type OpContext } from './registry';

type Active = GateDef & {
	path: string;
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
export async function heldBranch(ctx: OpContext, id: string) {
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

const hash = z.string().regex(/^[0-9a-f]{64}$/);
const entry = z.strictObject({ gate: z.uuid(), expected_def_hash: hash, source_hash: hash });
type Manifest = Map<string, z.infer<typeof entry>>;

// Resolve locations only from Live. A shared file must update all its active checks together.
async function resolveManifest(ctx: OpContext, requested: Manifest) {
	const rows = await ctx.db.query<Active>(
		`SELECT g.id, 'G-' || g.seq AS name, g.title, g.description, d.spec->>'path' AS path,
 d.runner,d.spec,d.rule,d.tolerance,d.source_hash,d.def_hash
 FROM gate g JOIN gate_def d ON d.gate_id=g.id AND d.def_hash=g.def_hash
 WHERE g.state='active' AND d.spec->>'path' IN (
 SELECT v.spec->>'path' FROM gate a JOIN gate_def v ON v.gate_id=a.id AND v.def_hash=a.def_hash
 WHERE a.state='active' AND a.id=ANY($1::uuid[]))
 ORDER BY g.seq FOR SHARE OF g`,
		[[...requested.keys()]]
	);
	const paths = new Map<string, string>();
	for (const g of rows) {
		const pin = requested.get(g.id);
		if (!pin) throw new OpError(400, 'incomplete_manifest');
		if (
			pin.expected_def_hash !== g.def_hash ||
			defHash(g) !== g.def_hash ||
			!RUNNABLE.includes(g.runner) ||
			!g.path ||
			!validMountPath(g.path)
		)
			throw new OpError(400, 'policy_changed');
		if (paths.has(g.path) && paths.get(g.path) !== pin.source_hash)
			throw new OpError(400, 'source_mismatch');
		paths.set(g.path, pin.source_hash);
	}
	if (rows.length !== requested.size) throw new OpError(400, 'policy_changed');
	return { rows, paths };
}

async function record(
	ctx: OpContext,
	intent: string,
	requested: Manifest,
	sources: Map<string, Uint8Array>
) {
	// Exclude policy activation of new siblings while concurrent imports remain compatible.
	await ctx.db.query('LOCK TABLE gate_change IN ROW EXCLUSIVE MODE NOWAIT');
	const { rows, paths } = await resolveManifest(ctx, requested);
	const pending = new Map((await changesOf(ctx, [intent])).map((c) => [c.gate_id, c.def_hash]));
	const proposed: {
		gate: string;
		name: string;
		path: string;
		def_hash: string;
		source_hash: string;
	}[] = [];
	const skipped: { path: string; why: string }[] = [];
	for (const [path, hash] of paths) {
		const bytes = sources.get(path);
		if (!bytes || (await storeBlob(ctx, bytes, 'text/typescript')) !== hash)
			throw new OpError(400, 'source_mismatch');
	}
	for (const g of rows) {
		const source_hash = paths.get(g.path)!;
		const def = { ...g, source_hash };
		const def_hash = defHash(def);
		if (pending.has(g.id) && pending.get(g.id) !== def_hash)
			throw new OpError(400, 'pending_change');
		if (def_hash === g.def_hash || pending.has(g.id)) {
			skipped.push({ path: g.path, why: 'unchanged' });
			continue;
		}
		await storeVersion(ctx, g.id, def, def_hash, g.title, g.description, true);
		proposed.push({ gate: g.id, name: g.name, path: g.path, source_hash, def_hash });
	}
	if (proposed.length) await propose(ctx, intent, proposed);
	return { proposed, skipped };
}

export const gateFromBranchOps = [
	defineOp({
		name: 'gate.from_branch',
		kind: 'mutation',
		description:
			'Propose source-only changes at a commit on the claimed intent branch. Include every active gate sharing each file, its current definition hash and the new BLAKE3 source hash. Live verifies the bytes and preserves rules. New gates use gate.define, removals use gate.retire. The change travels with its intent and takes effect when its signed release is live.',
		input: z.strictObject({
			intent: intentKey,
			commit: z.string().regex(/^[0-9a-f]{40}$/),
			entries: z.array(entry).min(1)
		}),
		run: async (ctx, i) => {
			const requested = new Map(i.entries.map((e) => [e.gate.toLowerCase(), e]));
			if (requested.size !== i.entries.length) throw new OpError(400, 'duplicate_gate');
			const id = await intentId(ctx, i.intent);
			const { branch, token } = await editing(ctx, id, heldBranch);
			const forge = ctx.ports.forge;
			if (!forge) throw new OpError(400, 'no_forge: live cannot read GitHub here');
			const { paths } = await resolveManifest(ctx, requested);
			if (!(await forge.history(branch, 5)).includes(i.commit))
				throw new OpError(400, `bad_input: ${i.commit} is not on the intent's branch ${branch}`);
			const sources = new Map<string, Uint8Array>();
			const files = [...paths];
			for (let n = 0; n < files.length; n += 4) {
				await Promise.all(
					files.slice(n, n + 4).map(async ([path, hash]) => {
						const bytes = await forge.raw(path, i.commit);
						if (blobHash(bytes) !== hash) throw new OpError(400, 'source_mismatch');
						sources.set(path, bytes);
					})
				);
			}
			return editing(ctx, id, async (t, id) => {
				const now = await heldBranch(t, id);
				if (now.branch !== branch || now.token !== token) throw new OpError(403, 'not_holder');
				const out = await record(t, id, requested, sources);
				const [w] = await t.db.query<{ txid: string }>(`SELECT pg_current_xact_id()::text AS txid`);
				return { ...out, commit: i.commit, txid: w.txid };
			});
		}
	})
];
