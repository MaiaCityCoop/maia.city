// A YouTube video. Metadata and thumbnail from YouTube's oEmbed (no key). The transcript,
// in order: Zernio's caption track, which it reads only for videos of a channel connected to
// Zernio; then Supadata for any public video, where its key is set; else none (partial). We
// never read YouTube's caption endpoints ourselves: they refuse cloud addresses.
import * as z from 'zod';
import { NetError, textOf } from './net';
import type { Adapter, AdapterContext, Cue, Source } from './types';

const HOSTS = /^(www\.|m\.|music\.)?(youtube\.com|youtube-nocookie\.com)$|^youtu\.be$/;
const ID = /^[A-Za-z0-9_-]{11}$/;

/** The 11-character video id of a watch, short, embed, live or youtu.be link; null otherwise. */
export function videoIdOf(url: URL): string | null {
	if (!HOSTS.test(url.hostname)) return null;
	const path = url.pathname.split('/').filter(Boolean);
	const id =
		url.hostname === 'youtu.be'
			? path[0]
			: path[0] === 'watch'
				? url.searchParams.get('v')
				: ['shorts', 'embed', 'live', 'v'].includes(path[0] ?? '')
					? path[1]
					: null;
	return id && ID.test(id) ? id : null;
}

const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

/** [m:ss] or [h:mm:ss] for a time in seconds. */
export function stamp(seconds: number): string {
	const s = Math.floor(seconds);
	const [h, m, r] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
	const pad = (n: number) => String(n).padStart(2, '0');
	return h ? `[${h}:${pad(m)}:${pad(r)}]` : `[${m}:${pad(r)}]`;
}

/** Cues as Markdown paragraphs of about 30 seconds, each opened by its timestamp. */
export function cuesToText(cues: Cue[]): string {
	const paragraphs: string[] = [];
	let start = -Infinity;
	for (const c of cues) {
		const words = c.text.replace(/\s+/g, ' ').trim();
		if (!words) continue;
		if (c.start - start >= 30) {
			paragraphs.push(`${stamp(c.start)} ${words}`);
			start = c.start;
		} else paragraphs[paragraphs.length - 1] += ` ${words}`;
	}
	return paragraphs.join('\n\n');
}

async function fromZernio(id: string, ctx: AdapterContext): Promise<Source | null> {
	// Zernio unreachable: none of our channels is asked; the other sources still are.
	const accounts = await ctx.zernio.accounts().catch(() => []);
	for (const a of accounts.filter((a) => a.platform === 'youtube' && a.active)) {
		const track = await ctx.zernio.captions(a.id, id);
		if (track) return readable({ ...track, via: 'zernio' });
	}
	return null;
}

/** A transcript with cues reads as timestamped paragraphs. */
const readable = (s: Source): Source => (s.cues?.length ? { ...s, text: cuesToText(s.cues) } : s);

async function transcriptOf(id: string, ctx: AdapterContext): Promise<Source | null> {
	const ours = await fromZernio(id, ctx);
	if (ours) return ours;
	const theirs = await ctx.transcriber?.transcribe(watchUrl(id));
	return theirs ? readable(theirs) : null;
}

/** The fields of YouTube's oEmbed answer this adapter reads, checked before use. */
const oEmbed = z.object({
	title: z.string().optional(),
	author_name: z.string().optional(),
	author_url: z.string().optional(),
	thumbnail_url: z.string().optional()
});

export const youtube: Adapter = {
	id: 'youtube',
	kind: 'video',
	match: (url) => videoIdOf(url) !== null,
	canonical: (url) => watchUrl(videoIdOf(url)!),
	async read(url, ctx) {
		const id = videoIdOf(url)!;
		const oembed = await ctx.get(
			`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(id))}`
		);
		// 401: embedding is off or the video is private; 404: it does not exist.
		if (oembed.status !== 200) throw new NetError(`unreachable: YouTube answered ${oembed.status}`);
		const parsed = oEmbed.safeParse(JSON.parse(textOf(oembed)));
		if (!parsed.success)
			throw new NetError('unreachable: YouTube answered an oEmbed of another shape');
		const o = parsed.data;
		const source = await transcriptOf(id, ctx);
		return {
			metadata: {
				title: o.title?.trim() || `YouTube video ${id}`,
				author: o.author_name,
				by: o.author_url ? [{ name: o.author_name ?? '', url: o.author_url }] : [],
				thumbnailUrl: o.thumbnail_url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
				extra: { videoId: id, channel: o.author_name, channelUrl: o.author_url }
			},
			source
		};
	}
};
