// Sounds for films and pictures for looks. Whoever makes one (fal) keeps it for a while under a
// public link; we need it for good, so the server takes it from there into its own storage, named
// by its hash.
import * as z from 'zod';
import { egress } from '../services';
import { storeBlob } from './blob-store';
import { defineOp, OpError, type OpContext } from './registry';

const HOST = 'fal.media';
const isTheirs = (url: string) => {
	const { protocol, hostname } = new URL(url);
	return protocol === 'https:' && (hostname === HOST || hostname.endsWith(`.${HOST}`));
};

/** Takes what lies under a link of theirs; `kind` is what it has to be. */
async function taken(ctx: OpContext, url: string, kind: 'sound' | 'picture') {
	if (!isTheirs(url)) throw new OpError(400, `bad_input: a link on https://${HOST}`);
	const res = await egress('fal', url, { redirect: 'error' });
	if (!res.ok) throw new OpError(400, `bad_input: that link answered ${res.status}`);
	const type = (res.headers.get('content-type') ?? 'nothing').split(';')[0];
	if (!TYPES[kind].test(type)) throw new OpError(400, `bad_input: ${type} is no ${kind}`);
	const bytes = new Uint8Array(await res.arrayBuffer());
	return { hash: await storeBlob(ctx, bytes, type), size: bytes.length };
}
const TYPES = { sound: /^audio\//, picture: /^image\/(jpeg|webp|png)$/ };

export const engineSoundOps = [
	defineOp({
		name: 'engine.sound',
		kind: 'mutation',
		description:
			"Keeps a sound for films, from its public link on fal.media (at most 5 MB). Answers `sound`, its hash: name it in a film's `sounds` ({ id, lane: voice | music | effect, sound, title, at, seconds, skip, volume, in, out, to }). `at` is a second of the film; with `to` ({ shot }, { line } or { world: a second of the world, as a piece that lands }) it counts from there, and the sound moves along. The film's `lines` and `lights` stand or go along the same way.",
		input: z.object({ url: z.url().max(2000) }),
		run: async (ctx, { url }) => {
			const { hash, size } = await taken(ctx, url, 'sound');
			return { sound: hash, size };
		}
	}),
	defineOp({
		name: 'engine.picture',
		kind: 'mutation',
		description:
			"Keeps a photograph for looks, from its public link on fal.media (jpeg, webp or png, at most 5 MB). Answers `picture`, its hash: name it in the `pictures` of a look's data, at most four, all of one size. A pass of that look reads them with picture(which, uv, halved).",
		input: z.object({ url: z.url().max(2000) }),
		run: async (ctx, { url }) => {
			const { hash, size } = await taken(ctx, url, 'picture');
			return { picture: hash, size };
		}
	})
];
