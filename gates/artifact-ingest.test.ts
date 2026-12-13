// G (I-169) Any link becomes an artifact read from its source, through one pipeline. A YouTube
// video keeps its title, thumbnail and transcript (Zernio for our channel, Supadata for any other,
// partial with neither); a web page keeps its Open Graph data and readable text; the model writes
// a description of at most 3 sentences (I-174) and a summary, an overview then the key points, only
// from a verified answer; a link is kept once; private
// addresses are refused; avenMAIA may ingest. Every network call here is a fake.
import { beforeAll, expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import type { User } from '../api/identity';
import type { AiGateway } from '../api/ai';
import type { Fetched } from '../api/extract/net';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-ingest', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const { provide, run } = useLocal('ingest', { as: admin });

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const VIDEO = 'dQw4w9WgXcQ';
const OTHER = 'aaaaaaaaaaa';
const MUTE = 'bbbbbbbbbbb';
const PAGE = `<html><head><title>Fallback</title>
<meta property="og:title" content="Cooperatives &amp; cities">
<meta property="og:description" content="How cities grow from cooperatives.">
<meta property="og:image" content="/img/cover.jpg"><meta property="og:site_name" content="Commons">
<script>window.track('ignore me')</script></head>
<body><nav>Home | About</nav><article><h1>Cooperatives</h1><p>First point.</p>
<p>Second <b>point</b>.</p><ul><li>One</li><li>Two</li></ul></article><footer>(c)</footer></body></html>`;

const answers = new Map<string, Fetched>();
const ok = (url: string, contentType: string, body: string | Uint8Array, status = 200) =>
	answers.set(url, {
		status,
		url,
		contentType,
		bytes: typeof body === 'string' ? new TextEncoder().encode(body) : body
	});
const oembed = (id: string) =>
	`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`;

/** The model's answer: verified unless the prompt says otherwise; 3 paragraphs to see the cap. */
let verified = true;
const gateway: AiGateway = {
	chat: async () => ({
		verified,
		message: {
			role: 'assistant',
			content:
				'{"description": "It is one. It costs $3.50 in U.S. stores.\\n\\nIt answers three. It goes on four.", "summary": "An overview of it.\\n\\n- Point A\\n- Point B"}'
		}
	})
};

beforeAll(async () => {
	for (const [id, title] of [
		[VIDEO, 'Our talk'],
		[OTHER, 'Their talk'],
		[MUTE, 'Silent film']
	]) {
		ok(
			oembed(id),
			'application/json',
			JSON.stringify({
				title,
				author_name: 'Maia City',
				thumbnail_url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
			})
		);
		ok(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`, 'image/jpeg', JPEG);
	}
	ok('https://commons.example/post?id=7', 'text/html; charset=utf-8', PAGE);
	ok('https://commons.example/img/cover.jpg', 'image/jpeg', JPEG);
	ok(oembed('ccccccccccc'), 'text/html', 'Not Found', 404);

	const net = await import('../api/extract/net');
	provide('get', async (url) => {
		const a = answers.get(url);
		if (!a) throw new net.NetError(`unreachable: no fake for ${url}`);
		return a;
	});
	const zernio = await import('../api/zernio');
	const fake = zernio.fakePublisher();
	fake.accounts = async () => [{ id: 'yt-ours', platform: 'youtube', active: true }];
	fake.tracks.set(VIDEO, {
		text: 'Hello all. Welcome.',
		language: 'en',
		cues: [
			{ start: 0, end: 2, text: 'Hello all.' },
			{ start: 40, end: 42, text: 'Welcome.' }
		]
	});
	provide('publisher', fake);
	provide('transcriber', {
		transcribe: async (url) =>
			url.endsWith(OTHER)
				? {
						text: 'Their words.',
						via: 'supadata',
						language: 'de',
						cues: [{ start: 65, end: 70, text: 'Their words.' }]
					}
				: null
	});
	provide('ai', gateway);
});

const text = async (hash: string) => (await run('blob.text', { hash })).text as string;

test('a video of our channel keeps title, thumbnail and its Zernio transcript, on its intent', async () => {
	const { id: intent } = await run('intent.create', { title: 'Watch list' });
	const r = await run('artifact.ingest', { url: `https://youtu.be/${VIDEO}?t=10`, intent });
	expect([r.kind, r.subtype, r.title, r.status, r.deduped]).toEqual([
		'video',
		'youtube',
		'Our talk',
		'ready',
		false
	]);
	// I-174: the model's 4 sentences are cut to 3, in one paragraph; its overview and points are kept.
	expect(r.description).toBe('It is one. It costs $3.50 in U.S. stores. It answers three.');
	expect(r.summary).toBe('An overview of it.\n\n- Point A\n- Point B');

	const full = await run('artifact.get', { id: r.id });
	expect(full.url).toBe(`https://www.youtube.com/watch?v=${VIDEO}`);
	expect(full.meta).toMatchObject({ videoId: VIDEO, sourceVia: 'zernio', writtenBy: 'model' });
	expect(await text(full.source_hash)).toBe('[0:00] Hello all.\n\n[0:40] Welcome.');
	expect(full.thumbnail_hash).toMatch(/^[0-9a-f]{64}$/);
	expect(full.thumbnail_url).toBeTruthy();
	expect(full.referenced_by.intents.map((i: { id: string }) => i.id)).toEqual([intent]);
	const row = (await run('artifact.library')).find((x: { id: string }) => x.id === r.id);
	expect([row.subtype, row.status, !!row.thumbnail_url]).toEqual(['youtube', 'ready', true]);
});

test("another channel's video is transcribed by Supadata; with no transcript it is partial", async () => {
	const theirs = await run('artifact.ingest', { url: `https://www.youtube.com/shorts/${OTHER}` });
	const full = await run('artifact.get', { id: theirs.id });
	expect([theirs.status, full.meta.sourceVia, full.meta.language]).toEqual([
		'ready',
		'supadata',
		'de'
	]);
	expect(await text(full.source_hash)).toBe('[1:05] Their words.');

	const mute = await run('artifact.ingest', { url: `https://m.youtube.com/watch?v=${MUTE}` });
	const m = await run('artifact.get', { id: mute.id });
	expect([mute.status, m.source_hash, m.title, !!m.thumbnail_hash]).toEqual([
		'partial',
		null,
		'Silent film',
		true
	]);
});

test('a web page keeps its Open Graph data and readable text, without scripts or navigation', async () => {
	const r = await run('artifact.ingest', {
		url: 'https://commons.example/post?id=7&utm_source=x#top'
	});
	expect([r.kind, r.subtype, r.title, r.status]).toEqual([
		'article',
		'web',
		'Cooperatives & cities',
		'ready'
	]);
	const full = await run('artifact.get', { id: r.id });
	expect(full.url).toBe('https://commons.example/post?id=7');
	expect(full.meta.site).toBe('Commons');
	expect(full.thumbnail_hash).toMatch(/^[0-9a-f]{64}$/);
	const page = await text(full.source_hash);
	expect(page).toBe('# Cooperatives\n\nFirst point.\n\nSecond point.\n\n- One\n- Two');
	expect(page).not.toMatch(/ignore me|Home \| About|\(c\)/);
});

test('without a verified answer the source writes the description and the summary stays empty', async () => {
	verified = false;
	try {
		const r = await run('artifact.ingest', {
			url: 'https://commons.example/post?id=7',
			refresh: true
		});
		expect([r.description, r.summary, r.deduped]).toEqual([
			'How cities grow from cooperatives.',
			'',
			false
		]);
	} finally {
		verified = true;
	}
});

test('a link is kept once: any form of the same video returns the first', async () => {
	const first = await run('artifact.ingest', { url: `https://www.youtube.com/watch?v=${VIDEO}` });
	const again = await run('artifact.ingest', {
		url: `https://www.youtube.com/embed/${VIDEO}?si=abc`
	});
	expect(again.deduped).toBe(true);
	expect(again.id).toBe(first.id);
	const { url } = await run('artifact.get', { id: first.id });
	const all = await run('artifact.library');
	expect(all.filter((x: { url: string }) => x.url === url).length).toBe(1);
});

test('a missing video is refused, and nothing is saved', async () => {
	const before = (await run('artifact.library')).length;
	await expect(
		run('artifact.ingest', { url: 'https://youtu.be/ccccccccccc' })
	).rejects.toMatchObject({ status: 400 });
	expect((await run('artifact.library')).length).toBe(before);
});

test('the real GET reaches only the public internet', async () => {
	const { guardedGet } = await import('../api/extract/net');
	const { isPublic } = await import('../api/services');
	for (const ip of [
		'127.0.0.1',
		'10.1.2.3',
		'172.20.0.1',
		'192.168.1.1',
		'169.254.169.254',
		'::1',
		'::',
		'fd00::1',
		'fe80::1',
		'::ffff:10.0.0.1'
	])
		expect(isPublic(ip)).toBe(false);
	for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700::1111']) expect(isPublic(ip)).toBe(true);
	await expect(guardedGet('http://169.254.169.254/latest/meta-data')).rejects.toThrow('not_public');
	await expect(guardedGet('http://[::1]:8787/health')).rejects.toThrow('not_public');
	await expect(guardedGet('ftp://example.com/x')).rejects.toThrow('not_http');
});

// I-307: an IPv4 address inside IPv6, as `new URL` writes it (::ffff:a9fe:a9fe), is the IPv4
// address it reaches. Each is refused directly and behind a redirect, by every 'public' service.
const SMUGGLED = [
	'http://[::ffff:127.0.0.1]/',
	'http://[::ffff:169.254.169.254]/latest/meta-data',
	'http://[::ffff:10.0.0.1]/',
	'http://[::127.0.0.1]/',
	'http://[64:ff9b::a9fe:a9fe]/',
	'http://[2002:a9fe:a9fe::1]/'
];

test('an IPv4 address carried in IPv6 is refused, directly and behind a redirect', async () => {
	const { guardedGet } = await import('../api/extract/net');
	const { isPublic } = await import('../api/services');
	let refused = 0;
	for (const link of SMUGGLED) {
		expect(isPublic(new URL(link).hostname)).toBe(false);
		if (
			await guardedGet(link).then(
				() => false,
				(e) => /not_public/.test(e.message)
			)
		)
			refused++;
	}
	expect(refused).toBe(SMUGGLED.length);
	// A public-looking site that redirects to one: the redirect is dialled through the same check.
	const asked: string[] = [];
	useNetwork(async (u) => {
		asked.push(String(u));
		const to = SMUGGLED[asked.length - 1] ?? SMUGGLED[0];
		return new Response(null, { status: 302, headers: { location: to } });
	});
	try {
		for (const _ of SMUGGLED)
			await expect(guardedGet('http://redirects.example.org/')).rejects.toThrow('not_public');
	} finally {
		useNetwork(null);
	}
	expect(asked.every((u) => u.startsWith('http://redirects.example.org/'))).toBe(true);
});

test('every public service dials through the check, and the address checked is the one dialled', async () => {
	const { SERVICES, egress } = await import('../api/services/transport');
	const open = Object.entries(SERVICES).filter(([, s]) => s.hosts === 'public');
	expect(open.map(([n]) => n).sort()).toEqual(['polarFiles', 'web']);
	const { createServer } = await import('node:http');
	let reached = 0;
	const server = createServer((_, res) => (reached++, res.end('inside')));
	await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
	const { port } = server.address() as { port: number };
	try {
		for (const [name] of open) {
			for (const link of SMUGGLED)
				await expect(egress(name as never, link)).rejects.toThrow('not_public');
			// A name that resolves to a private address is refused in the dial's own lookup.
			await expect(egress(name as never, `http://localhost:${port}/`)).rejects.toThrow(
				'not_public'
			);
		}
	} finally {
		server.close();
	}
	expect(reached).toBe(0);
});

test('avenMAIA may ingest a link, and is told to when one is pasted', async () => {
	const { authorize } = await import('../api/access');
	const her = { id: 'u-ri', name: 'Sam', role: 'admin', agent: true, client: 'avenMAIA' };
	expect(() => authorize(her as never, 'artifact.ingest')).not.toThrow();
	const { readFileSync } = await import('node:fs');
	const maia = readFileSync(new URL('../api/prompts.ts', import.meta.url), 'utf8');
	expect(maia).toMatch(/pastes a link[^.]*artifact\.ingest/);
});
