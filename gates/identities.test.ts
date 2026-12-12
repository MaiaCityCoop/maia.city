// G (I-189) Identities. Who made something is an identity (a human, an agent or a coop) that speaks
// from accounts on any platform (a YouTube channel, an X or Instagram profile, a website, its Maia
// City account). One rule turns a link into an account (api/shared/accounts.ts); an account belongs to
// one identity; an artifact points at the account it came from (ref rel 'author'), so clustering
// (link, move, merge) carries what an account made. Every member is an identity; the coop and its
// agent are seeded. Only admins (and avenMAIA for an admin) see or change identities. Network is faked.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { readFileSync } from 'node:fs';
import type { User } from '../api/identity';
import type { Fetched } from '../api/extract/net';
import { accountOf } from '../api/shared';

let run: (name: string, input?: object, user?: User) => Promise<any>;
let sql: (q: string, p?: unknown[]) => Promise<any[]>;
let script: (q: string) => Promise<unknown>;
useLocal('identities');
const admin: User = {
	id: 'u-id-admin',
	name: 'Ada',
	role: 'admin',
	liveRole: 'admin',
	agent: false
};
const traveler: User = {
	...admin,
	id: 'u-id-trav',
	name: 'Tim',
	role: 'traveler',
	liveRole: 'traveler'
};

const answers = new Map<string, Fetched>();
const ok = (url: string, contentType: string, body: string) =>
	answers.set(url, { status: 200, url, contentType, bytes: new TextEncoder().encode(body) });
const oembed = (id: string) =>
	`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`;

beforeAll(async () => {
	const ops = await import('../api/ops');
	run = (name, input = {}, user = admin) => ops.runOp(name, input, user);
	const { getAdapters } = await import('../api/adapters');
	sql = (q, p = []) => getAdapters().db.query(q, p);
	script = (q) => getAdapters().db.pool.query(q);
	// Two videos of one channel, its handle written in two cases; a page of a site.
	for (const [id, url] of [
		['aaaaaaaaaaa', 'https://www.youtube.com/@ByDegrees'],
		['bbbbbbbbbbb', 'https://youtube.com/@bydegrees']
	])
		ok(
			oembed(id),
			'application/json',
			JSON.stringify({ title: `Video ${id}`, author_name: 'By Degrees', author_url: url })
		);
	ok(
		'https://commons.example/post',
		'text/html',
		'<html><head><title>Commons</title><meta property="og:site_name" content="Commons"></head><body><p>Text.</p></body></html>'
	);
	const net = await import('../api/extract/net');
	net.setGet(async (url) => {
		const a = answers.get(url);
		if (!a) throw new net.NetError(`unreachable: no fake for ${url}`);
		return a;
	});
	(await import('../api/extract/supadata')).setTranscriber(undefined);
	(await import('../api/ai')).setAiGateway({
		chat: async () => ({
			verified: true,
			message: {
				role: 'assistant',
				content: '{"description": "One.", "summary": "Two.\\n\\n- Three"}'
			}
		})
	});
}, 30_000);
afterAll(async () => {
	(await import('../api/ai')).setAiGateway(null);
	(await import('../api/extract/net')).setGet(null);
});

const named = async (name: string) =>
	((await run('identity.list', { q: name })) as any[]).find((i) => i.name === name);

test('one rule turns a link into an account, the same for every way it is written', () => {
	const same = [
		['https://www.youtube.com/@ByDegrees', 'https://m.youtube.com/@bydegrees/videos'],
		['https://twitter.com/Samuel', 'https://x.com/samuel?s=20'],
		['https://instagram.com/maia.city/', 'https://www.instagram.com/maia.city'],
		['https://www.linkedin.com/in/Ada', 'https://linkedin.com/in/ada/'],
		['https://maia.city/', 'https://www.maia.city/about']
	];
	for (const [a, b] of same) expect(accountOf(a), a).toEqual(accountOf(b));
	expect(accountOf('https://www.youtube.com/@ByDegrees')).toEqual({
		platform: 'youtube',
		url: 'https://www.youtube.com/@bydegrees',
		handle: '@bydegrees'
	});
	expect(accountOf('https://x.com/samuel')).toMatchObject({ platform: 'x', handle: '@samuel' });
	expect(accountOf('https://github.com/MaiaCityCoop/maia.city')).toMatchObject({
		platform: 'github',
		url: 'https://github.com/maiacitycoop'
	});
	expect(accountOf('https://maia.city/x')).toMatchObject({
		platform: 'web',
		url: 'https://maia.city'
	});
	// A video, a post, a search: no account.
	for (const no of [
		'https://www.youtube.com/watch?v=aaaaaaaaaaa',
		'https://x.com/i/web/status/1',
		'https://www.instagram.com/p/abc',
		'mailto:a@b.c'
	])
		expect(accountOf(no), no).toBeNull();
});

test('every member is an identity with its Maia City account; the coop and its agent are seeded', async () => {
	// A member seen by this environment for the first time (onboarding keeps their email).
	const tim = { ...traveler, email: 'tim@example.org' };
	await run('onboarding.status', {}, tim);
	await run('onboarding.status', {}, tim);
	const mine = await sql(
		`SELECT i.kind, i.name FROM identity_account a JOIN identity i ON i.id = a.identity_id
		 WHERE a.platform = 'maia' AND a.external_id = $1`,
		[tim.id]
	);
	expect(mine).toEqual([{ kind: 'human', name: 'Tim' }]);
	// Members from before: the migration gives each one an identity, once.
	await sql(`INSERT INTO member (user_id, name, live_role) VALUES ('u-before', 'Bea', 'traveler')`);
	const migration = readFileSync('db/migrations/env/20261209150000_identities.sql', 'utf8');
	await script(migration);
	await script(migration);
	expect((await named('Bea'))?.member_id).toBe('u-before');
	expect((await named('Bea')).accounts).toHaveLength(1);
	expect((await named('Maia City'))?.kind).toBe('coop');
	expect((await named('avenMAIA'))?.kind).toBe('agent');
	// The members' rows on the Identities page say who is a member.
	const tims = await named('Tim');
	expect([tims.member_id, tims.accounts[0].platform]).toEqual(['u-id-trav', 'maia']);
});

test('an ingested link is authored by the account its source credits; one channel is one identity', async () => {
	const a = await run('artifact.ingest', { url: 'https://youtu.be/aaaaaaaaaaa' });
	const b = await run('artifact.ingest', { url: 'https://www.youtube.com/watch?v=bbbbbbbbbbb' });
	const page = await run('artifact.ingest', { url: 'https://commons.example/post' });
	const [ra, rb, rp] = await Promise.all(
		[a, b, page].map((r) => run('artifact.get', { id: r.id }))
	);
	expect(ra.authors).toHaveLength(1);
	expect(ra.authors[0]).toMatchObject({
		platform: 'youtube',
		handle: '@bydegrees',
		url: 'https://www.youtube.com/@bydegrees',
		name: 'By Degrees',
		kind: null
	});
	expect(rb.authors[0].account_id).toBe(ra.authors[0].account_id);
	expect(rp.authors[0]).toMatchObject({
		platform: 'web',
		url: 'https://commons.example',
		name: 'Commons'
	});
	// A refresh keeps the author; nobody has said yet what kind of identity these are.
	await run('artifact.ingest', { url: 'https://youtu.be/aaaaaaaaaaa', refresh: true });
	expect((await run('artifact.get', { id: a.id })).authors).toHaveLength(1);
	const unclassified = (await run('identity.list', { kind: 'unclassified' })) as any[];
	expect(unclassified.map((i) => i.name).sort()).toEqual(['By Degrees', 'Commons']);
	expect((await named('By Degrees')).authored).toBe(2);
	// An artifact added by hand gets its author by the account's link.
	const { id: manual } = await run('artifact.add', {
		kind: 'article',
		title: 'Notes',
		url: 'https://notes.example/1'
	});
	// An artifact has any number of authors, kept in order.
	await run('artifact.author', {
		artifact: manual,
		authors: [
			{ url: 'https://x.com/bydegrees', name: 'By Degrees on X' },
			{ url: 'https://github.com/ada', name: 'Ada' }
		]
	});
	const both = (await run('artifact.get', { id: manual })).authors;
	expect(both.map((a: any) => [a.platform, a.handle])).toEqual([
		['x', '@bydegrees'],
		['github', 'ada']
	]);
	await expect(
		run('artifact.author', { artifact: manual, authors: [{ url: 'https://x.com/i/web/status/1' }] })
	).rejects.toThrow(/not_an_account/);
});

test('clustering: link, refuse a taken account, merge, split; what an account made follows it', async () => {
	const degrees = await named('By Degrees');
	await run('identity.update', { id: degrees.id, kind: 'coop' });
	await run('identity.link', { identity: degrees.id, url: 'https://www.instagram.com/bydegrees/' });
	// The X account is its own identity (made by artifact.author): linking it here is refused, by name.
	await expect(
		run('identity.link', { identity: degrees.id, url: 'https://twitter.com/ByDegrees' })
	).rejects.toThrow(/account_taken: https:\/\/x\.com\/bydegrees is By Degrees on X/);
	await expect(
		run('identity.create', {
			kind: 'human',
			name: 'Copy',
			links: ['https://youtube.com/@ByDegrees']
		})
	).rejects.toThrow(/account_taken/);
	// The same person on X: merge, and the note it authored comes along.
	const onX = await named('By Degrees on X');
	const merged = await run('identity.merge', { from: onX.id, into: degrees.id });
	expect(merged.accounts.map((a: any) => a.platform).sort()).toEqual(['instagram', 'x', 'youtube']);
	expect(merged.kind).toBe('coop');
	expect(merged.artifacts).toHaveLength(3);
	// The note's second author (Ada on GitHub) stays its own identity: an artifact has many authors.
	expect((await named('Ada'))?.authored).toBe(1);
	await expect(run('identity.get', { id: onX.id })).rejects.toThrow(/not_found/);
	// Split the X account off again: it takes its note with it, the channel keeps its videos.
	const x = merged.accounts.find((a: any) => a.platform === 'x');
	const { identity: alone } = await run('identity.move', { account: x.id });
	expect((await run('identity.get', { id: alone })).artifacts).toHaveLength(1);
	expect((await run('identity.get', { id: degrees.id })).artifacts).toHaveLength(2);
	// A new identity made by hand, with its links.
	const ada = await run('identity.create', {
		kind: 'human',
		name: 'Ada Lovelace',
		links: ['https://ada.example/blog', 'https://www.linkedin.com/in/ada']
	});
	expect(ada.accounts.map((a: any) => a.url).sort()).toEqual([
		'https://ada.example',
		'https://www.linkedin.com/in/ada'
	]);
	// Members stay themselves.
	const tim = await named('Tim');
	const bea = await named('Bea');
	await expect(run('identity.move', { account: tim.accounts[0].id })).rejects.toThrow(
		/member_account/
	);
	await expect(run('identity.merge', { from: tim.id, into: bea.id })).rejects.toThrow(
		/two_members/
	);
});

test('only admins, and avenMAIA for an admin, see or change identities', async () => {
	for (const op of ['identity.list', 'identity.create', 'identity.merge', 'artifact.author'])
		await expect(run(op, {}, traveler)).rejects.toThrow(/forbidden/);
	const { matrix } = await import('../api/access');
	const holders = (cap: string) =>
		Object.entries(matrix())
			.filter(([, caps]) => (caps as string[]).includes(cap))
			.map(([group]) => group);
	// avenMAIA does what the page asks of her, for an admin only (never more than her person, G-216).
	for (const cap of ['identity.list', 'identity.merge', 'identity.link', 'artifact.author'])
		expect(holders(cap), cap).toEqual(['admin', 'avenmaia']);
});

test('the Identities page lists every identity with its accounts, read-only (G-5); an artifact names its authors', () => {
	const page = readFileSync('src/lib/Identities.svelte', 'utf8');
	expect(page).toContain("op<Identity[]>('identity.list'");
	expect(page).toContain("op<Full>('identity.get'");
	expect(page).toContain('PLATFORM_LABEL');
	expect(page).toContain('KIND_LABEL');
	// Agent-driven: no fields; linking, merging and splitting are asked of avenMAIA.
	expect(page).not.toMatch(/<input|<select|<textarea|contenteditable/);
	expect(page).toContain('Ask avenMAIA');
	expect(page).not.toContain('<table');
	expect(page).toContain('flex-wrap');
	const apps = readFileSync('src/lib/apps.ts', 'utf8');
	expect(apps).toMatch(/view: 'identities',[\s\S]*?who: 'admin'/);
	const route = readFileSync('src/routes/+page.svelte', 'utf8');
	expect(route).toContain("view === 'identities'");
	const artifact = readFileSync('src/lib/ArtifactView.svelte', 'utf8');
	expect(artifact).toContain('r.authors');
	expect(artifact).toContain('onIdentity');
});
