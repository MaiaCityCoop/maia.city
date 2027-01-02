// Sounds, videos and pictures for films. Whoever makes one (fal) keeps it for a while under a public link; a film needs
// it for good, so the server takes it from there into its own storage, named by its hash.
import * as z from 'zod';
import { config } from '../config';
import { egress } from '../services';
import { fetchedParts, storeParts } from './blob-parts';
import { MAX_BLOB, storeBlob } from './blob-store';
import { origin, SAID, told } from './recipes';
import { defineOp, OpError, type OpContext } from './registry';
import { holes } from './sound-holes';

const HOST = 'fal.media';
const isTheirs = (url: string) => {
	const { protocol, hostname } = new URL(url);
	return protocol === 'https:' && (hostname === HOST || hostname.endsWith(`.${HOST}`));
};

const NOT_THEIRS = `bad_input: a link on https://${HOST}`;
const input = z.object({ url: z.url().max(2000), ...SAID });
type Input = z.output<typeof input>;
/** Keeps it with how it was made; what nobody can say is not taken. */
async function withRecipe(
	ctx: OpContext,
	asked: Input,
	take: () => Promise<{ hash: string; size: number }>
) {
	if (!isTheirs(asked.url)) throw new OpError(400, NOT_THEIRS);
	const from = await origin(ctx, asked);
	const { hash, size } = await take();
	await told(ctx, [{ hash, ...from }]);
	return { hash, size };
}

type Wanted = { name: string; is: RegExp };
const SOUND: Wanted = { name: 'sound', is: /^audio\// };
/** Only what is pixels: an SVG could hold a script. */
const PICTURE: Wanted = { name: 'picture', is: /^image\/(png|webp|jpeg)$/ };
async function small(ctx: OpContext, url: string, { name, is }: Wanted) {
	const most = MAX_BLOB;
	const res = await egress('fal', url, { redirect: 'error' });
	if (!res.ok) throw new OpError(400, `bad_input: that link answered ${res.status}`);
	const type = (res.headers.get('content-type') ?? 'nothing').split(';')[0];
	const wrong = !is.test(type);
	if (wrong || Number(res.headers.get('content-length')) > most) {
		await res.body?.cancel();
		throw new OpError(400, wrong ? `bad_input: ${type} is no ${name}` : 'too_large');
	}
	const bytes = new Uint8Array(await res.arrayBuffer());
	const missing = holes(bytes);
	if (missing > 0.02)
		throw new OpError(
			400,
			`bad_input: ${missing.toFixed(2)} s are missing in its times, and a browser closes such a gap. Write them as silence (ffmpeg: -af aresample=async=1:first_pts=0)`
		);
	return { hash: await storeBlob(ctx, bytes, type, most), size: bytes.length };
}
/** However large it is, only one piece of it is in memory at a time. */
function video(ctx: OpContext, url: string) {
	const { piece, maxVideo } = config.fal;
	const parts = () => fetchedParts(url, { kind: 'video', piece, most: maxVideo });
	return storeParts(ctx, parts);
}

export const engineSoundOps = [
	defineOp({
		name: 'engine.sound',
		kind: 'mutation',
		description:
			"Keeps a sound for films, from its public link on fal.media (at most 5 MB). Its recipe stays with it: that of the run of fal it came from (fal.ingest writes one down that fal.make did not run), or `how` in words, with `from`. Answers `sound`, its hash: name it in a film's `sounds` ({ id, lane: voice | music | effect, sound, title, at, seconds, skip, volume, in, out, to }). `at` is a second of the film; with `to` ({ shot }, { line } or { world: a second of the world, as a piece that lands }) it counts from there, and the sound moves along. The film's `lines` and `lights` stand or go along the same way.",
		input,
		run: async (ctx, asked) => {
			const { hash, size } = await withRecipe(ctx, asked, () => small(ctx, asked.url, SOUND));
			return { sound: hash, size };
		}
	}),
	defineOp({
		name: 'engine.picture_add',
		capability: 'engine.sound',
		kind: 'mutation',
		description:
			"Keeps a picture for a film or a world, from its public link on fal.media (PNG, WebP or JPEG, at most 5 MB), with its recipe as for engine.sound. Answers `picture`, its hash: name it as the film's `thumbnail`, its card in Timelines (a world's `thumbnail` is its card in the Playground), or in its `cover.cutout` ({ picture, title, at: its middle, a share of the width, high: a share of the height }). The cut-out stands at the foot of the cover, before all else, so what is round it is transparent.",
		input,
		run: async (ctx, asked) => {
			const { hash, size } = await withRecipe(ctx, asked, () => small(ctx, asked.url, PICTURE));
			return { picture: hash, size };
		}
	}),
	defineOp({
		name: 'engine.video_add',
		capability: 'engine.sound',
		kind: 'mutation',
		description:
			"Keeps a video for films, from its public link on fal.media (at most 5 GB; one of several GB takes minutes, and asked for again after a lost answer it is only read once more), with its recipe as for engine.sound. Answers `video`, its hash: name it in a film's `clips` ({ id, video, title, at, seconds, skip, to }). While a clip lies there it is seen instead of the world, silent: its sound is a sound of the film's own. `at` and `to` are as for engine.sound.",
		input,
		run: async (ctx, asked) => {
			const { hash, size } = await withRecipe(ctx, asked, () => video(ctx, asked.url));
			return { video: hash, size };
		}
	})
];
