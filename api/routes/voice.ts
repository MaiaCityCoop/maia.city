// Voice input for the avenMAIA chat (I-39): POST /api/voice/transcribe takes the recorded audio
// as the raw body (Content-Type audio/*) and answers { text } once the transcript's receipt is
// verified. The chat then sends that text as the admin's prompt, the same path as typing.
import { Hono } from 'hono';
import { getAdapters } from '../adapters';
import type { AppEnv, User } from '../identity';
import { may } from '../access';

/** About two minutes of compressed speech is far below this. */
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

const fail = (error: string, status: 400 | 403 | 413 | 415) => Response.json({ error }, { status });

/** Transcribes one recording for an admin; every refusal is a JSON { error } with its status. */
export async function transcribeAudio(
	user: User,
	audio: ArrayBuffer | null,
	type: string
): Promise<Response> {
	if (!may(user, 'voice.use')) return fail('forbidden', 403);
	if (!type.startsWith('audio/')) return fail('not_audio', 415);
	if (!audio || audio.byteLength === 0) return fail('empty_audio', 400);
	if (audio.byteLength > MAX_AUDIO_BYTES) return fail('audio_too_large', 413);
	const gateway = getAdapters().ports.asr;
	if (!gateway) return fail('ai_unavailable', 400);
	const r = await gateway.transcribe(new Blob([audio], { type }));
	if (!r.verified) return fail('unverified_answer', 400);
	return Response.json({ text: r.text.trim(), receiptId: r.receiptId ?? null });
}

export const voiceRoutes = new Hono<AppEnv>().post('/transcribe', async (c) => {
	const type = c.req.header('content-type') ?? '';
	if (Number(c.req.header('content-length') ?? 0) > MAX_AUDIO_BYTES)
		return fail('audio_too_large', 413);
	const audio = type.startsWith('audio/') ? await c.req.arrayBuffer() : null;
	return transcribeAudio(c.get('user'), audio, type);
});
