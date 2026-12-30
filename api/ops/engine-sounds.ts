// Sounds and videos for films. Whoever makes one (fal) keeps it for a while under a public link; a film needs
// it for good, so the server takes it from there into its own storage, named by its hash.
import * as z from 'zod';
import { config } from '../config';
import { egress } from '../services';
import { MAX_BLOB, storeBlob } from './blob-store';
import { defineOp, OpError, type OpContext } from './registry';

const HOST = 'fal.media';
const isTheirs = (url: string) => {
	const { protocol, hostname } = new URL(url);
	return protocol === 'https:' && (hostname === HOST || hostname.endsWith(`.${HOST}`));
};

const input = z.object({ url: z.url().max(2000) });

async function kept(ctx: OpContext, url: string, kind: 'sound' | 'video', most: number) {
	if (!isTheirs(url)) throw new OpError(400, `bad_input: a link on https://${HOST}`);
	const res = await egress('fal', url, { redirect: 'error' });
	if (!res.ok) throw new OpError(400, `bad_input: that link answered ${res.status}`);
	const type = (res.headers.get('content-type') ?? 'nothing').split(';')[0];
	const wants = kind === 'sound' ? 'audio/' : 'video/';
	const wrong = !type.startsWith(wants);
	if (wrong || Number(res.headers.get('content-length')) > most) {
		await res.body?.cancel();
		throw new OpError(400, wrong ? `bad_input: ${type} is no ${kind}` : 'too_large');
	}
	const bytes = new Uint8Array(await res.arrayBuffer());
	return { hash: await storeBlob(ctx, bytes, type, most), size: bytes.length };
}

export const engineSoundOps = [
	defineOp({
		name: 'engine.sound',
		kind: 'mutation',
		description:
			"Keeps a sound for films, from its public link on fal.media (at most 5 MB). Answers `sound`, its hash: name it in a film's `sounds` ({ id, lane: voice | music | effect, sound, title, at, seconds, skip, volume, in, out, to }). `at` is a second of the film; with `to` ({ shot }, { line } or { world: a second of the world, as a piece that lands }) it counts from there, and the sound moves along. The film's `lines` and `lights` stand or go along the same way.",
		input,
		run: async (ctx, { url }) => {
			const { hash, size } = await kept(ctx, url, 'sound', MAX_BLOB);
			return { sound: hash, size };
		}
	}),
	defineOp({
		name: 'engine.video_add',
		capability: 'engine.sound',
		kind: 'mutation',
		description:
			"Keeps a video for films, from its public link on fal.media (at most 50 MB). Answers `video`, its hash: name it in a film's `clips` ({ id, video, title, at, seconds, skip, to }). While a clip lies there it is seen instead of the world, silent: its sound is a sound of the film's own. `at` and `to` are as for engine.sound.",
		input,
		run: async (ctx, { url }) => {
			const { hash, size } = await kept(ctx, url, 'video', config.fal.maxFile);
			return { video: hash, size };
		}
	})
];
