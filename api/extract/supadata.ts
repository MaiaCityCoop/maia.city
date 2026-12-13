// I-169: transcripts of public YouTube videos that are not on our channel, from Supadata
// (api.supadata.ai, free plan: 100 transcripts a month). mode=native asks only for the caption
// track YouTube already has, one credit each; a video without one gives none (partial). Behind one
// seam: where SUPADATA_API_KEY is set (live), the real client; everywhere else none. Only the
// video's public URL goes to Supadata.
import { config } from '../config';
import type { Source } from './types';
import { credential, egress } from '../services';

export type Transcriber = { transcribe(videoUrl: string): Promise<Source | null> };

/** Supadata's Transcript: chunks with offset and duration in milliseconds, or one string. */
type Transcript = {
	content?: { text: string; offset: number; duration: number }[] | string;
	lang?: string;
	jobId?: string;
};

/** A Supadata answer as a Source; null for no transcript (or a job, which we do not wait for). */
export function sourceOf(t: Transcript): Source | null {
	if (typeof t.content === 'string')
		return t.content.trim() ? { text: t.content.trim(), via: 'supadata', language: t.lang } : null;
	const cues = (t.content ?? []).map((c) => ({
		start: c.offset / 1000,
		end: (c.offset + c.duration) / 1000,
		text: c.text
	}));
	if (!cues.length) return null;
	return { text: cues.map((c) => c.text).join(' '), via: 'supadata', language: t.lang, cues };
}

function supadata(apiKey: string): Transcriber {
	return {
		async transcribe(videoUrl) {
			const query = new URLSearchParams({ url: videoUrl, mode: 'native' });
			const res = await egress('supadata', `${config.supadata.baseUrl}/transcript?${query}`, {
				headers: { 'x-api-key': apiKey }
				// Unreachable: no transcript, and the video is kept as partial.
			}).catch(() => null);
			// transcript-unavailable, limit-exceeded, ...: no transcript, the video is kept as partial.
			if (!res?.ok) return null;
			return sourceOf((await res.json()) as Transcript);
		}
	};
}

export function getTranscriber(): Transcriber | null {
	const key = credential('supadata');
	return key ? supadata(key) : null;
}
