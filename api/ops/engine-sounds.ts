// Sounds for films. Whoever makes one (fal) keeps it for a while under a public link; a film needs
// it for good, so the server takes it from there into its own storage, named by its hash.
import * as z from 'zod';
import { egress } from '../services';
import { storeBlob } from './blob-store';
import { defineOp, OpError } from './registry';

const HOST = 'fal.media';
const isTheirs = (url: string) => {
	const { protocol, hostname } = new URL(url);
	return protocol === 'https:' && (hostname === HOST || hostname.endsWith(`.${HOST}`));
};

export const engineSoundOps = [
	defineOp({
		name: 'engine.sound',
		kind: 'mutation',
		description:
			"Keeps a sound for films, from its public link on fal.media (at most 5 MB). Answers `sound`, its hash: name it in a film's `sounds` ({ id, lane: voice | music | effect, sound, title, at, seconds, skip, volume, in, out, to }). `at` is a second of the film; with `to` ({ shot }, { line } or { world: a second of the world, as a piece that lands }) it counts from there, and the sound moves along. The film's `lines` and `lights` stand or go along the same way.",
		input: z.object({ url: z.url().max(2000) }),
		run: async (ctx, { url }) => {
			if (!isTheirs(url)) throw new OpError(400, `bad_input: a link on https://${HOST}`);
			const res = await egress('fal', url, { redirect: 'error' });
			if (!res.ok) throw new OpError(400, `bad_input: that link answered ${res.status}`);
			const type = (res.headers.get('content-type') ?? 'nothing').split(';')[0];
			if (!type.startsWith('audio/')) throw new OpError(400, `bad_input: ${type} is no sound`);
			const bytes = new Uint8Array(await res.arrayBuffer());
			return { sound: await storeBlob(ctx, bytes, type), size: bytes.length };
		}
	})
];
