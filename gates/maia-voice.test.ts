// I-39: voice input in the avenMAIA chat. The admin records speech; POST /api/voice/transcribe
// sends it to the larger Qwen ASR on RedPill through the attested seam (api/asr.ts), answers
// only with a verified transcript, and the chat sends that transcript as the prompt, the same
// way as typed text.
import { beforeAll, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { User } from '../api/identity';
import { useLocal } from '../test/helpers/local';

const { provide } = useLocal('gate-voice');

let transcribeAudio: (user: User, audio: ArrayBuffer | null, type: string) => Promise<Response>;
let asrModel = '';

beforeAll(async () => {
	({ transcribeAudio } = await import('../api/routes/voice'));
	asrModel = (await import('../api/config')).config.ai.asrModel;
});

const admin: User = { id: 'u-1', name: 'Samuel', role: 'admin', liveRole: 'admin', agent: false };
const audio = new Uint8Array([26, 69, 223, 163, 1, 2, 3, 4]).buffer;
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('speech is transcribed by the larger Qwen ASR, verified, and answered as text', async () => {
	expect(asrModel).toBe('qwen/qwen3-asr-1.7b');
	const seen: Blob[] = [];
	provide('asr', {
		async transcribe(blob) {
			seen.push(blob);
			return { text: '  Delegate I-12 to Claude. ', verified: true, receiptId: 'r-1' };
		}
	});
	const res = await transcribeAudio(admin, audio, 'audio/webm');
	expect(res.status).toBe(200);
	expect(await res.json()).toEqual({ text: 'Delegate I-12 to Claude.', receiptId: 'r-1' });
	expect(seen).toHaveLength(1);
	expect(seen[0].type).toBe('audio/webm');
	expect(new Uint8Array(await seen[0].arrayBuffer())).toEqual(new Uint8Array(audio));
});

test('an unverified transcript is never used', async () => {
	provide('asr', { transcribe: async () => ({ text: 'archive everything', verified: false }) });
	const res = await transcribeAudio(admin, audio, 'audio/webm');
	expect(res.status).toBe(400);
	expect(await res.json()).toEqual({ error: 'unverified_answer' });
});

test('admins only, audio only, nothing empty or too large', async () => {
	let calls = 0;
	provide('asr', { transcribe: async () => (calls++, { text: 'x', verified: true }) });
	expect((await transcribeAudio({ ...admin, role: 'traveler' }, audio, 'audio/webm')).status).toBe(
		403
	);
	expect((await transcribeAudio(admin, audio, 'text/plain')).status).toBe(415);
	expect((await transcribeAudio(admin, new ArrayBuffer(0), 'audio/webm')).status).toBe(400);
	expect(
		(await transcribeAudio(admin, new ArrayBuffer(10 * 1024 * 1024 + 1), 'audio/ogg')).status
	).toBe(413);
	expect(calls).toBe(0);
});

test('the API serves it; the chat records with a button and sends the transcript as the prompt', async () => {
	const app = (await import('../api/index')).app;
	expect(app.routes.some((r) => r.method === 'POST' && r.path === '/api/voice/transcribe')).toBe(
		true
	);
	const voice = read('../src/lib/VoiceInput.svelte');
	expect(voice).toContain('MediaRecorder');
	expect(voice).toContain('/api/voice/transcribe');
	expect(voice).not.toMatch(/<(input|textarea|select)\b|contenteditable/);
	const chat = read('../src/lib/MaiaChat.svelte');
	expect(chat).toMatch(/import VoiceInput from '\.\/VoiceInput\.svelte'/);
	expect(chat).toMatch(
		/<VoiceInput[^>]*onTranscript=\{\(text\) => \(\(draft = text\), send\(\)\)\}/
	);
});
