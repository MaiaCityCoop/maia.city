// Voice input for the avenMAIA chat (I-39): POST /api/voice/transcribe takes the recorded audio
// as the raw body (Content-Type audio/*) and answers { text } once the transcript's receipt is
// verified. The chat then sends that text as the admin's prompt, the same path as typing.
import { Hono } from 'hono';
import type { AppEnv } from '../identity';
import { transcribeAudio, MAX_AUDIO_BYTES } from '../ops';

export const voiceRoutes = new Hono<AppEnv>().post('/transcribe', async (c) => {
	const type = c.req.header('content-type') ?? '';
	if (Number(c.req.header('content-length') ?? 0) > MAX_AUDIO_BYTES)
		return Response.json({ error: 'audio_too_large' }, { status: 413 });
	const audio = type.startsWith('audio/') ? await c.req.arrayBuffer() : null;
	return transcribeAudio(c.get('user'), audio, type);
});
