import {
	libraryRows,
	isRatchet,
	CURRENT_GATE,
	GATE_OBLIGATION,
	currentResult,
	type GateResult
} from './gate-library';
// The gate library (I-6): gates are standalone and versioned. Every version is immutable
// and named by its def_hash; activating a version may never loosen the gate's rule.
import * as z from 'zod';
import { owningSkill, SKILLS, type Skill } from '../shared';
import { gateTwins } from './duplicates';
import { QUESTION, REVISION_FROM } from './delivery';
import { defHash, isLooserCheck, parseRule } from '../gates';
import { propose, storeVersion, withdraw } from './gate-changes';
import { HISTORICAL, RUNNABLE, RUNNERS } from './open-work';
import { intentKey, editing } from './intent-edit';
import { storeBlob } from './blob-store';
import { defineOp, OpError, type DbContext, type OpContext, one } from './registry';
import { DEF_ROW, D_DEF_ROW, G_GATE_ROW } from './gate-columns';
import { offsetOf, paged, PAGING } from './page';

const TXID = 'pg_current_xact_id()::text AS txid';
const uuid = z.uuid();
const hash = z.string().regex(/^[0-9a-f]{64}$/);
/** A gate by id or by its short name ("G-3", "3"). */
const gateKey = z.union([uuid, z.string().regex(/^(G-)?\d+$/i)]);

const rule = z
	.string()
	.trim()
	.regex(/^(>=|<=|==|>|<) -?[0-9.]+$/)
	.refine((r) => {
		try {
			parseRule(r);
			return true;
		} catch {
			return false;
		}
	}, 'bad rule');

async function gateId(ctx: OpContext, key: string): Promise<string> {
	if (uuid.safeParse(key).success) return key;
	const row = await one(
		ctx.db.query<{ id: string }>('SELECT id FROM gate WHERE seq = $1', [
			Number(key.replace(/^G-/i, ''))
		])
	);
	return row.id;
}

export { RUNNABLE };

/**
 * Review every active runnable definition on first install. After that only signed
 * keys, global checks and these intents' own requirements can select an active gate.
 */
export function plannedGates(ctx: DbContext, intents: string | string[] | null) {
	return ctx.db.query<{ gate_id: string }>(
		`SELECT g.id AS gate_id, 'G-' || g.seq AS name, g.title, g.def_hash, d.runner, d.spec, d.rule, d.source_hash
		 FROM gate g JOIN gate_def d ON d.gate_id = g.id AND d.def_hash = g.def_hash
		 WHERE g.state = 'active' AND d.runner = ANY($2::text[])
		   AND (NOT EXISTS (SELECT 1 FROM delivery.stream) OR g.scope = 'global'
		        OR g.id IN (SELECT to_id FROM ref WHERE from_id = ANY($1::uuid[]) AND rel = 'requires')
                OR EXISTS (SELECT 1 ${GATE_OBLIGATION}
                     JOIN delivery.policy p ON o.key=ANY(p.required)
                     JOIN delivery.stream s ON s.policy=p.digest
                     WHERE gd.gate_id=g.id AND gd.def_hash=g.def_hash AND gd.runner=g.runner))
		 ORDER BY g.seq`,
		[intents === null ? [] : [intents].flat(), RUNNABLE]
	);
}

type AuditRow = {
	id: string;
	skill: string | null;
	name: string;
	title: string;
	scope: string;
	state: string;
	runner: string;
	intents: { name: string; state: string }[];
	last_main: { pass: boolean; value: number; ms: number | null; commit_sha: string } | null;
};
const STATUSES = [
	'measured',
	'historical',
	'building',
	'text',
	'idle',
	'draft',
	'retired'
] as const;

function auditStatus(g: AuditRow, onMain: Set<string>): (typeof STATUSES)[number] {
	if (g.state !== 'active') return g.state === 'draft' ? 'draft' : 'retired';
	if (HISTORICAL.includes(g.runner)) return 'historical';
	if (!RUNNABLE.includes(g.runner)) return 'text';
	if (onMain.has(g.id)) return 'measured';
	return g.intents.some((i) => i.state !== 'archived') ? 'building' : 'idle';
}

type Def = {
	def_hash: string;
	runner: string;
	spec: Record<string, unknown>;
	rule: string;
	tolerance: number;
	source_hash: string;
};

/** I-451: the most ratchet slack a gate may start with. No later version can raise it. */
const TOLERANCE_CAP = 0.05;

/** A new version may never loosen the active rule, however it is activated (I-6). */
async function refuseLooser(ctx: OpContext, id: string, next: Def) {
	const [cur] = await ctx.db.query<Def>(
		`SELECT ${D_DEF_ROW} FROM gate g JOIN gate_def d ON d.gate_id = g.id AND d.def_hash = g.def_hash
		 WHERE g.id = $1 AND g.state = 'active'`,
		[id]
	);
	if (!cur && next.tolerance > TOLERANCE_CAP)
		throw new OpError(400, `tolerance_cap: a new gate takes at most ${TOLERANCE_CAP}`);
	if (cur && cur.def_hash !== next.def_hash && isLooserCheck(next, cur))
		throw new OpError(400, 'looser_rule');
}

/** I-103: is this a Brain intent (titled "Brain <n>: ...")? */
async function isBrainIntent(ctx: OpContext, intent: string | null): Promise<boolean> {
	if (!intent) return false;
	const [r] = await ctx.db.query(
		`SELECT 1 FROM intent WHERE id = $1 AND title ~ '^Brain [0-9]+:'`,
		[intent]
	);
	return !!r;
}

/** I-103, I-130: an owned gate sits in its Skill and nowhere else; it lands there when none is given. */
function ownedBy(owner: Skill | undefined, skill: Skill | undefined): Skill | undefined {
	if (!owner) return skill;
	if (skill && skill !== owner)
		throw new OpError(400, `bad_input: this gate belongs to the Skill ${owner}`);
	return owner;
}

export const gateOps = [
	defineOp({
		name: 'gate.define',
		kind: 'mutation',
		description:
			'Record a gate definition with a source hash, runner, rule, tolerance and skill. A new gate without an intent stays in draft. Version changes require an intent and cannot loosen the rule. Use deterministic inputs. The change travels with its intent: it is verified with the code, named on the release card and takes effect when the signed release is observed.',
		input: z.object({
			id: gateKey.optional(),
			intent: intentKey.optional(),
			title: z.string().trim().min(1).max(120),
			description: z.string().max(4000).optional(),
			runner: z.enum(RUNNERS),
			spec: z.object({
				path: z.string().regex(/^[\w./-]+$/),
				name: z.string().max(200).optional()
			}),
			rule,
			tolerance: z.number().min(0).lt(1).optional(),
			strength: z.enum(['proved', 'tested', 'measured', 'reviewed', 'guideline']),
			scope: z.enum(['global', 'referenced']).optional(),
			/** I-84: the one Skill it belongs to (I-69), so a new gate never lands in 'No skill yet'. */
			skill: z.enum(SKILLS).optional(),
			source: z.union([
				z.object({ base64: z.string().min(1), contentType: z.string().max(100).optional() }),
				z.object({ hash })
			])
		}),
		run: async (ctx, g) => {
			let source_hash: string;
			if ('hash' in g.source) {
				await one(ctx.db.query('SELECT 1 FROM blob WHERE hash = $1', [g.source.hash]));
				source_hash = g.source.hash;
			} else {
				const bytes = new Uint8Array(Buffer.from(g.source.base64, 'base64'));
				source_hash = await storeBlob(ctx, bytes, g.source.contentType ?? 'text/typescript');
			}
			const def = {
				runner: g.runner,
				spec: g.spec,
				rule: g.rule,
				tolerance: g.tolerance ?? 0,
				source_hash
			};
			const def_hash = defHash(def);
			if (g.id && g.intent === undefined)
				throw new OpError(400, 'bad_input: a new version of a gate is proposed on an intent');
			const write = async (ctx: OpContext, intent: string | null) => {
				const id = g.id ? await gateId(ctx, g.id) : crypto.randomUUID();
				const owner =
					owningSkill(g.spec.path) ??
					(!g.id && (await isBrainIntent(ctx, intent)) ? 'Brain' : undefined);
				const skill = ownedBy(owner, g.skill);
				// A proposal leaves an existing gate as it is until its PR merges.
				await refuseLooser(ctx, id, { ...def, def_hash });
				if (!g.id) {
					await ctx.db.query(
						`INSERT INTO gate (id, title, description, runner, spec, rule, strength, scope, owner, skill_id, state)
					 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, (SELECT id FROM skill WHERE name = $10), 'draft')`,
						[
							id,
							g.title,
							g.description ?? '',
							g.runner,
							JSON.stringify(g.spec),
							g.rule,
							g.strength,
							g.scope ?? 'referenced',
							ctx.user.name,
							skill ?? null
						]
					);
				}
				const txid = await storeVersion(ctx, id, def, def_hash, g.title, g.description);
				// Without an intent a new gate is only a draft: nothing but a merged proposal activates it.
				// I-86: a twin is reported for reuse, never merged: this gate keeps its own UUID.
				const duplicates = await gateTwins(ctx, id, def_hash);
				if (!intent) return { id, def_hash, txid, duplicates };
				return {
					id,
					def_hash,
					txid: await propose(ctx, intent, [{ gate: id, def_hash }]),
					duplicates
				};
			};
			return g.intent === undefined ? write(ctx, null) : editing(ctx, g.intent, write);
		}
	}),
	defineOp({
		name: 'gate.retire',
		kind: 'mutation',
		description:
			'Propose removing a gate. It travels with its intent, is named on the release card and leaves when the signed release is observed. Its history stays.',
		input: z.object({ id: gateKey, intent: intentKey }),
		run: async (ctx, i) => {
			const id = await gateId(ctx, i.id);
			return editing(ctx, i.intent, async (ctx, intent) => ({
				id,
				txid: await propose(ctx, intent, [{ gate: id, def_hash: null }])
			}));
		}
	}),
	defineOp({
		name: 'gate.withdraw',
		kind: 'mutation',
		description:
			'Withdraw one pending change from this intent. The stored version and proposals on other intents remain available. Applied changes cannot be withdrawn.',
		input: z.object({ id: gateKey, intent: intentKey }),
		run: async (ctx, i) => {
			const id = await gateId(ctx, i.id);
			return editing(ctx, i.intent, async (ctx, intent) => ({
				id,
				txid: await withdraw(ctx, intent, id)
			}));
		}
	}),
	// I-56: people are asked on the board, not in a chat.
	defineOp({
		name: 'decision.list',
		kind: 'query',
		description:
			"What waits for a person: intents that asked a question (intent.ask), newest first. Gate changes wait for no one: they travel with their intent's PR (I-73)." +
			PAGING(50),
		input: z.object(paged(50, 200)),
		run: async (ctx, i) => ({
			intents: await ctx.db.query(
				`SELECT i.id, 'I-' || i.seq AS name, i.title, i.needs_decision AS question, i.updated_at
                 ${REVISION_FROM} WHERE (${QUESTION}) IS NOT NULL
                 ORDER BY i.updated_at DESC, i.seq DESC LIMIT $1 OFFSET $2`,
				[i.limit, offsetOf(i.cursor)]
			)
		})
	}),
	defineOp({
		name: 'gate.library',
		kind: 'query',
		description:
			"Every gate for the Skills view, global ones first: its Skill (I-69) and that Skill's line (I-103: the skill table is the one source), rule, strength, state, baseline, active def_hash, the active policy's verified snapshot result (latest, null until verified), historical main (the value of its latest verdict on main), its trend (the values of its last 20 verdicts on main, oldest first) and how many intents require it. ratchet: true answers only the active ratchets (a rule with <=, <, >= or >, tightened by its baseline), the one read for questions such as which ratchets are not at their target; ask for fields (name, title, rule, baseline, main) to keep it short (I-233)." +
			PAGING(100),
		input: z.object({ ratchet: z.boolean().optional(), ...paged(100, 500) }),
		run: async (ctx, i) => {
			const offset = offsetOf(i.cursor);
			if (!i.ratchet) return libraryRows(ctx, i.limit, offset);
			// The rule's direction lives in api/gates (one source), so the filter runs here, then the page.
			const ratchets = (await libraryRows(ctx, null, 0)).filter(isRatchet);
			return ratchets.slice(offset, offset + i.limit);
		}
	}),
	defineOp({
		name: 'gate.skill',
		kind: 'mutation',
		description: `Put a gate in its one Skill (I-69): ${SKILLS.join(', ')}. A grouping for the Skills view and for agents, not part of the gate's definition: no new version, no approval. A Security check in force stays in Security.`,
		input: z.object({ gate: gateKey, skill: z.enum(SKILLS) }),
		run: async (ctx, { gate, skill }) => {
			const id = await gateId(ctx, gate);
			const [at] = await ctx.db.query<{
				path: string;
				brain: boolean;
				guarded: boolean;
				waiting: boolean;
			}>(
				`SELECT spec->>'path' AS path, state = 'active' AND EXISTS (SELECT 1 FROM skill s
				   WHERE s.id = g.skill_id AND s.name = 'Security') AND EXISTS (SELECT 1 ${GATE_OBLIGATION}
				   JOIN delivery.policy p ON o.key=ANY(p.required) JOIN delivery.stream s ON s.policy=p.digest
				   WHERE gd.gate_id=g.id AND gd.def_hash=g.def_hash) AS guarded, EXISTS (SELECT 1 FROM gate_change c JOIN delivery.change r ON r.intent=c.intent_id
				   WHERE c.gate_id=g.id AND c.applied_at IS NULL AND r.state IN ('ready','checking','verified')) AS waiting, EXISTS (SELECT 1 FROM ref r JOIN intent i ON i.id = r.from_id
				   WHERE r.rel = 'requires' AND r.to_id = g.id AND i.title ~ '^Brain [0-9]+:') AS brain
				 FROM gate g WHERE g.id = $1`,
				[id]
			);
			ownedBy(owningSkill(at.path) ?? (at.brain ? 'Brain' : undefined), skill);
			// I-467: the signer sees Security changes first, with the old version's result. A
			// check in force may not step out of that by a regrouping nobody signed.
			if (at.guarded && skill !== 'Security') throw new OpError(400, 'security_gate');
			// One that waits for a release was measured as what it is: it keeps its place until then.
			if (at.waiting) throw new OpError(400, 'check_waiting');
			const [row] = await ctx.db.query<{ id: string; txid: string }>(
				`UPDATE gate SET skill_id = (SELECT id FROM skill WHERE name = $2), updated_at = now()
				 WHERE id = $1 RETURNING id, ${TXID}`,
				[id, skill]
			);
			return row;
		}
	}),
	defineOp({
		name: 'gate.audit',
		kind: 'query',
		description:
			'Review gate coverage and skill assignments. Measured and building describe planned coverage. Historical reporters are inactive. Old main results do not prove a snapshot passed. Check the signed Live release for deployment evidence.',
		input: z.object({}),
		run: async (ctx) => {
			const onMain = new Set((await plannedGates(ctx, null)).map((g) => g.gate_id));
			const rows = await ctx.db.query<AuditRow>(
				`SELECT g.id, 'G-' || g.seq AS name, g.title, g.scope, g.state, g.runner,
				        (SELECT s.name FROM skill s WHERE s.id = g.skill_id) AS skill,
				        (SELECT coalesce(json_agg(json_build_object('name', 'I-' || i.seq, 'state', i.state) ORDER BY i.seq), '[]')
				           FROM ref r JOIN intent i ON i.id = r.from_id
				           WHERE r.to_id = g.id AND r.rel = 'requires') AS intents,
				        (SELECT json_build_object('pass', v.pass, 'value', v.value, 'ms', m.ms, 'commit_sha', v.commit_sha)
				           FROM verdict v LEFT JOIN measurement m ON m.id = v.measurement_id
				           WHERE v.gate_id = g.id AND v.ref = 'refs/heads/main'
				           ORDER BY v.at DESC LIMIT 1) AS last_main
				 FROM gate g ORDER BY g.seq`
			);
			const gates = rows.map((g) => ({ ...g, status: auditStatus(g, onMain) }));
			const counts = Object.fromEntries(
				STATUSES.map((s) => [s, gates.filter((g) => g.status === s).length])
			);
			// I-69: every active gate belongs to exactly one Skill; these have none yet.
			const no_skill = gates.filter((g) => g.state === 'active' && !g.skill).map((g) => g.name);
			return { counts, gates, no_skill };
		}
	}),
	defineOp({
		name: 'gate.get',
		kind: 'query',
		description:
			'One gate with every version, the ratchet history, its verified tip result and last 50 historical verdicts (a failing one with its run log_hash, for blob.text) and the intents that require it.',
		input: z.object({ id: gateKey }),
		run: async (ctx, i) => {
			const id = await gateId(ctx, i.id);
			const gate = await one(
				ctx.db.query<GateResult>(
					`SELECT ${G_GATE_ROW}, 'G-' || g.seq AS name, ${CURRENT_GATE} FROM gate g WHERE g.id = $1`,
					[id]
				)
			);
			const [defs, baselines, verdicts, intents] = await Promise.all([
				ctx.db.query(
					`SELECT ${DEF_ROW} FROM gate_def WHERE gate_id = $1 ORDER BY created_at DESC`,
					[id]
				),
				ctx.db.query('SELECT value, commit_sha, at FROM baseline WHERE gate_id = $1 ORDER BY at', [
					id
				]),
				ctx.db.query(
					`SELECT v.id, v.def_hash, v.commit_sha, v.ref, v.pr_number, v.value, v.limit_value, v.pass,
					        v.judge, v.at, CASE WHEN v.pass THEN NULL ELSE m.log_hash END AS log_hash
					 FROM verdict v LEFT JOIN measurement m ON m.id = v.measurement_id
					 WHERE v.gate_id = $1 ORDER BY v.at DESC, v.xmin::text::bigint DESC LIMIT 50`,
					[id]
				),
				ctx.db.query(
					`SELECT i.id, 'I-' || i.seq AS name, i.title, i.state FROM ref r JOIN intent i ON i.id = r.from_id
					 WHERE r.to_id = $1 AND r.rel = 'requires' ORDER BY i.seq`,
					[id]
				)
			]);
			return { ...currentResult(gate), defs, baselines, verdicts, required_by: intents };
		}
	})
];
