// I-189: identities. Who made something is an identity (a human, an agent or a coop) that speaks
// from accounts on any platform; an artifact points at the account it came from (ref rel 'author'),
// so clustering (moving accounts between identities: link, move, merge) never touches artifacts.
// Every member is an identity with its Maia City account. The account rule is api/shared/accounts.ts.
import * as z from 'zod';
import { accountOf, KINDS } from '../shared';
import type { Database } from '../adapters';
import { tx, type Q } from './brain-store';
import { link } from './intent-edit';
import { offsetOf, paged, PAGING } from './page';
import { defineOp, OpError, type OpContext, one } from './registry';

const TXID = 'pg_current_xact_id()::text AS txid';
const uuid = z.uuid();
const kind = z.enum(KINDS);
const name = z.string().trim().min(1).max(120);
const note = z.string().max(1000);
const profile = z
	.url()
	.regex(/^https?:\/\//)
	.max(2000);

/** Each identity's accounts, as one JSON list. */
const ACCOUNTS = `coalesce((SELECT json_agg(json_build_object('id', a.id, 'platform', a.platform,
	'handle', a.handle, 'url', a.url, 'source', a.source) ORDER BY a.platform, a.handle)
	FROM identity_account a WHERE a.identity_id = i.id), '[]') AS accounts`;
/** How many artifacts an identity authored, through any of its accounts. */
const AUTHORED = `(SELECT count(DISTINCT r.from_id)::int FROM ref r JOIN identity_account a ON a.id = r.to_id
	WHERE r.rel = 'author' AND a.identity_id = i.id) AS authored`;
/** The member behind an identity's Maia City account, if any. */
const MEMBER = `(SELECT a.external_id FROM identity_account a JOIN member m ON m.user_id = a.external_id
	WHERE a.identity_id = i.id AND a.platform = 'maia' LIMIT 1) AS member_id`;
const IDENTITY_COLUMNS = `i.id, i.kind, i.name, i.note, i.created_at, ${ACCOUNTS}, ${AUTHORED}, ${MEMBER}`;

/** An artifact's authors: each account it came from, with the identity behind it. */
export const AUTHORS_OF = `SELECT a.id AS account_id, a.platform, a.handle, a.url, i.id AS identity_id,
	i.name, i.kind FROM ref r JOIN identity_account a ON a.id = r.to_id JOIN identity i ON i.id = a.identity_id
	WHERE r.from_id = $1 AND r.rel = 'author' ORDER BY r.position`;

/**
 * A member's identity, made the first time this environment sees them: a human with their Maia City
 * account (its external id is the user id). Idempotent; one statement, so never half made.
 */
export async function ensureMemberIdentity(db: Database, user: { id: string; name: string }) {
	await db.query(
		`WITH i AS (
		   INSERT INTO identity (id, kind, name)
		   SELECT gen_random_uuid(), 'human', left($2, 120)
		   WHERE NOT EXISTS (SELECT 1 FROM identity_account WHERE platform = 'maia' AND external_id = $1)
		   RETURNING id)
		 INSERT INTO identity_account (id, identity_id, platform, handle, external_id, source)
		 SELECT gen_random_uuid(), i.id, 'maia', left($2, 200), $1, 'member' FROM i
		 ON CONFLICT DO NOTHING`,
		[user.id, user.name]
	);
}

/**
 * The account a link names, found or made. A new account gets an identity of its own, named
 * `name` (the author as the source credits them), with no kind until a person says which.
 */
export async function accountFor(
	ctx: OpContext,
	url: string,
	name: string,
	source: 'ingest' | 'admin'
): Promise<{ id: string; identity_id: string } | null> {
	const a = accountOf(url);
	if (!a) return null;
	const [known] = await ctx.db.query<{ id: string; identity_id: string }>(
		'SELECT id, identity_id FROM identity_account WHERE platform = $1 AND url = $2',
		[a.platform, a.url]
	);
	if (known) return known;
	const [made] = await ctx.db.query<{ id: string; identity_id: string }>(
		`WITH i AS (INSERT INTO identity (id, name, created_by) VALUES (gen_random_uuid(), left($4, 120), $5)
		   RETURNING id)
		 INSERT INTO identity_account (id, identity_id, platform, handle, url, source)
		 SELECT gen_random_uuid(), i.id, $1, $2, $3, $6 FROM i
		 ON CONFLICT (platform, url) DO NOTHING RETURNING id, identity_id`,
		[a.platform, a.handle, a.url, name.trim() || a.handle, ctx.user.id, source]
	);
	if (made) return made;
	// Made by someone else between our read and our write: theirs stands (an orphan identity is
	// left behind with no account, which identity.list does not show).
	const [theirs] = await ctx.db.query<{ id: string; identity_id: string }>(
		'SELECT id, identity_id FROM identity_account WHERE platform = $1 AND url = $2',
		[a.platform, a.url]
	);
	return theirs;
}

async function identityOrThrow(ctx: OpContext, id: string) {
	const i = await one(
		ctx.db.query<{ id: string; kind: string | null; name: string }>(
			'SELECT id, kind, name FROM identity WHERE id = $1',
			[id]
		)
	);
	return i;
}

/** An identity left with no account is gone: nothing can point at it any more. */
async function dropIfEmpty(q: Q, id: string) {
	await q(
		`DELETE FROM identity i WHERE i.id = $1
		 AND NOT EXISTS (SELECT 1 FROM identity_account a WHERE a.identity_id = i.id)`,
		[id]
	);
}

async function getIdentity(ctx: OpContext, id: string) {
	const identity = await one(
		ctx.db.query(`SELECT ${IDENTITY_COLUMNS} FROM identity i WHERE i.id = $1`, [id])
	);
	const artifacts = await ctx.db.query(
		`SELECT DISTINCT ON (s.id) s.id, s.kind, s.subtype, s.title, s.url, s.created_at, a.platform, a.handle
		 FROM ref r JOIN identity_account a ON a.id = r.to_id JOIN artifact s ON s.id = r.from_id
		 WHERE r.rel = 'author' AND a.identity_id = $1 ORDER BY s.id, s.created_at DESC`,
		[id]
	);
	return { ...identity, artifacts };
}

export const identityOps = [
	defineOp({
		name: 'identity.list',
		kind: 'query',
		description:
			"Every identity (I-189): humans, agents and coops, each with its accounts (YouTube, X, Instagram, a website, its Maia City account), how many artifacts it authored, and member_id when it is a member. kind 'unclassified' lists the authors read from links that nobody has classified yet; q finds words in a name, handle or account URL." +
			PAGING(1000),
		input: z.object({
			kind: z.enum([...KINDS, 'unclassified']).optional(),
			q: z.string().trim().max(200).optional(),
			...paged(1000, 1000)
		}),
		run: async (ctx, { kind: k, q, limit, cursor }) =>
			ctx.db.query(
				`SELECT ${IDENTITY_COLUMNS} FROM identity i
				 WHERE EXISTS (SELECT 1 FROM identity_account a WHERE a.identity_id = i.id)
				   AND ($1::text IS NULL OR ($1 = 'unclassified' AND i.kind IS NULL) OR i.kind = $1)
				   AND ($2::text IS NULL OR i.name ILIKE '%' || $2 || '%' OR EXISTS (
				     SELECT 1 FROM identity_account a WHERE a.identity_id = i.id
				       AND (a.handle ILIKE '%' || $2 || '%' OR a.url ILIKE '%' || $2 || '%')))
				 ORDER BY i.kind NULLS LAST, lower(i.name), i.id LIMIT $3 OFFSET $4`,
				[k ?? null, q || null, limit, offsetOf(cursor)]
			)
	}),
	defineOp({
		name: 'identity.get',
		kind: 'query',
		description:
			'One identity with its accounts and every artifact it authored, through any account.',
		input: z.object({ id: uuid }),
		run: (ctx, { id }) => getIdentity(ctx, id)
	}),
	defineOp({
		name: 'identity.create',
		kind: 'mutation',
		description:
			'Add an identity: a human, an agent or a coop, with the links of its accounts (a YouTube channel, an X or Instagram profile, a website). A link that is already an account of another identity is refused (account_taken): merge the two instead.',
		input: z.object({
			kind,
			name,
			note: note.optional(),
			links: z.array(profile).max(20).optional()
		}),
		run: async (ctx, { kind: k, name: n, note: t, links }) => {
			const accounts = (links ?? []).map((l) => {
				const a = accountOf(l);
				if (!a) throw new OpError(400, `not_an_account: ${l}`);
				return a;
			});
			if (!accounts.length)
				throw new OpError(400, 'bad_input: an identity needs at least one account link');
			const platforms = accounts.map((a) => a.platform);
			const urls = accounts.map((a) => a.url);
			// I-181: every link is checked in one read, and the identity and its accounts are one write.
			const [taken] = await ctx.db.query<{ name: string; identity_id: string; url: string }>(
				`SELECT i.name, a.identity_id, a.url FROM identity_account a JOIN identity i ON i.id = a.identity_id
				 JOIN unnest($1::text[], $2::text[]) AS l(platform, url) ON l.platform = a.platform AND l.url = a.url
				 LIMIT 1`,
				[platforms, urls]
			);
			if (taken)
				throw new OpError(
					400,
					`account_taken: ${taken.url} is ${taken.name} (${taken.identity_id})`
				);
			const id = crypto.randomUUID();
			await ctx.db.query(
				`WITH i AS (INSERT INTO identity (id, kind, name, note, created_by)
				   VALUES ($1, $2, $3, $4, $5) RETURNING id)
				 INSERT INTO identity_account (id, identity_id, platform, handle, url, source)
				 SELECT gen_random_uuid(), i.id, l.platform, l.handle, l.url, 'admin'
				 FROM i, unnest($6::text[], $7::text[], $8::text[]) AS l(platform, handle, url)`,
				[id, k, n, t ?? '', ctx.user.id, platforms, accounts.map((a) => a.handle), urls]
			);
			return getIdentity(ctx, id);
		}
	}),
	defineOp({
		name: 'identity.update',
		kind: 'mutation',
		description: "Correct an identity's kind (human, agent, coop), name or note.",
		input: z.object({
			id: uuid,
			kind: kind.optional(),
			name: name.optional(),
			note: note.optional()
		}),
		run: async (ctx, { id, kind: k, name: n, note: t }) => {
			await identityOrThrow(ctx, id);
			const [w] = await ctx.db.query(
				`UPDATE identity SET kind = coalesce($2, kind), name = coalesce($3, name),
				   note = coalesce($4, note), updated_at = now() WHERE id = $1 RETURNING id, ${TXID}`,
				[id, k ?? null, n ?? null, t ?? null]
			);
			return w;
		}
	}),
	defineOp({
		name: 'identity.link',
		kind: 'mutation',
		description:
			"Link one more account to an identity by its link (a YouTube channel, an X, Instagram, TikTok, LinkedIn or GitHub profile, a website). An account that is already another identity's is refused (account_taken, naming it): merge the two with identity.merge, or move the one account with identity.move.",
		input: z.object({ identity: uuid, url: profile }),
		run: async (ctx, { identity, url }) => {
			const who = await identityOrThrow(ctx, identity);
			const a = accountOf(url);
			if (!a) throw new OpError(400, `not_an_account: ${url}`);
			const [known] = await ctx.db.query<{ id: string; identity_id: string; name: string }>(
				`SELECT a.id, a.identity_id, i.name FROM identity_account a JOIN identity i ON i.id = a.identity_id
				 WHERE a.platform = $1 AND a.url = $2`,
				[a.platform, a.url]
			);
			if (known && known.identity_id !== who.id)
				throw new OpError(400, `account_taken: ${a.url} is ${known.name} (${known.identity_id})`);
			if (known) return { id: known.id, ...a };
			const [w] = await ctx.db.query<{ id: string; txid: string }>(
				`INSERT INTO identity_account (id, identity_id, platform, handle, url, source)
				 VALUES (gen_random_uuid(), $1, $2, $3, $4, 'admin') RETURNING id, ${TXID}`,
				[who.id, a.platform, a.handle, a.url]
			);
			return { ...w, ...a };
		}
	}),
	defineOp({
		name: 'identity.move',
		kind: 'mutation',
		description:
			"Move one account to another identity, or (no to) split it off into an identity of its own. What the account authored moves with it. An identity left with no account is removed. A member's Maia City account never moves.",
		input: z.object({ account: uuid, to: uuid.optional() }),
		run: async (ctx, { account, to }) => {
			const a = await one(
				ctx.db.query<{
					identity_id: string;
					platform: string;
					handle: string;
					source: string;
				}>('SELECT identity_id, platform, handle, source FROM identity_account WHERE id = $1', [
					account
				])
			);
			if (a.source === 'member')
				throw new OpError(400, 'member_account: a member stays their own identity');
			if (to === a.identity_id) return { identity: to };
			if (to) await identityOrThrow(ctx, to);
			const target = to ?? crypto.randomUUID();
			await tx(ctx, async (q) => {
				if (!to)
					await q('INSERT INTO identity (id, name, created_by) VALUES ($1, $2, $3)', [
						target,
						a.handle.slice(0, 120),
						ctx.user.id
					]);
				await q('UPDATE identity_account SET identity_id = $2 WHERE id = $1', [account, target]);
				await dropIfEmpty(q, a.identity_id);
			});
			return { identity: target };
		}
	}),
	defineOp({
		name: 'identity.merge',
		kind: 'mutation',
		description:
			"Two identities are one (the same person on YouTube and X): every account of from moves to into, with everything they authored, and from is removed. into keeps its name and kind (it takes from's kind if it had none). Two members are never merged.",
		input: z.object({ from: uuid, into: uuid }),
		run: async (ctx, { from, into }) => {
			if (from === into) throw new OpError(400, 'bad_input: from and into are the same identity');
			const [a, b] = await Promise.all([identityOrThrow(ctx, from), identityOrThrow(ctx, into)]);
			const members = await ctx.db.query(
				`SELECT DISTINCT identity_id FROM identity_account WHERE source = 'member' AND identity_id IN ($1, $2)`,
				[from, into]
			);
			if (members.length === 2) throw new OpError(400, 'two_members: two members are two people');
			await tx(ctx, async (q) => {
				await q('UPDATE identity_account SET identity_id = $2 WHERE identity_id = $1', [
					from,
					into
				]);
				if (!b.kind && a.kind)
					await q('UPDATE identity SET kind = $2, updated_at = now() WHERE id = $1', [
						into,
						a.kind
					]);
				await dropIfEmpty(q, from);
			});
			return getIdentity(ctx, into);
		}
	}),
	defineOp({
		name: 'artifact.author',
		kind: 'mutation',
		description:
			'Say who made an artifact: its authors, in order, each by the link of the account it came from (a YouTube channel, an X profile, a website) and optionally the name it goes by. Accounts and identities are made if new; authors already set stay, and the new ones follow them. artifact.ingest does this by itself for the links it reads.',
		input: z.object({
			artifact: uuid,
			authors: z
				.array(z.object({ url: profile, name: name.optional() }))
				.min(1)
				.max(20)
		}),
		run: async (ctx, { artifact, authors }) => {
			const r = await one(ctx.db.query('SELECT 1 FROM artifact WHERE id = $1', [artifact]));
			const bad = authors.find((a) => !accountOf(a.url));
			if (bad) throw new OpError(400, `not_an_account: ${bad.url}`);
			let txid = '';
			const made: { account: string; identity: string }[] = [];
			for (const a of authors) {
				const account = (await accountFor(ctx, a.url, a.name ?? '', 'admin'))!;
				txid = await link(ctx, artifact, 'author', account.id);
				made.push({ account: account.id, identity: account.identity_id });
			}
			return { authors: made, txid };
		}
	})
];
