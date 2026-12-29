// All sounds of a film as one track, mixed here from its cues. A piece at a time: a phone has not
// the memory for all of it at once.
import { type Cue, loudness } from './sound';

export const RATE = 48_000;
/** Seconds mixed at a time. */
const PIECE = 20;
const HEAD = 44;

type Offline = Pick<OfflineAudioContext, 'createBufferSource' | 'createGain' | 'startRendering'> & {
	destination: AudioNode;
};
const opened = (frames: number): Offline => new OfflineAudioContext(2, frames, RATE);

/** One cue in a piece that begins at second `from` of the film. */
function placed(into: Offline, cue: Cue, buffer: AudioBuffer, from: number) {
	const gone = Math.max(from - cue.at, 0);
	const begins = Math.max(cue.at - from, 0);
	const source = into.createBufferSource();
	const gain = into.createGain();
	source.buffer = buffer;
	source.connect(gain);
	gain.connect(into.destination);
	gain.gain.setValueAtTime(loudness(cue, gone), begins);
	for (const t of [cue.in, cue.seconds - cue.out, cue.seconds])
		if (t > gone) gain.gain.linearRampToValueAtTime(loudness(cue, t), begins + t - gone);
	source.start(begins, cue.skip + gone, cue.seconds - gone);
}

/** Louder than this is rounded off, so that a crescendo never crackles. */
const LOUD = 0.8;
function rounded(v: number): number {
	const over = Math.abs(v) - LOUD;
	return over <= 0 ? v : Math.sign(v) * (LOUD + (1 - LOUD) * Math.tanh(over / (1 - LOUD)));
}

/** Two channels as the whole numbers a sound file has. */
export function numbers(
	left: Float32Array,
	right: Float32Array
): { all: Int16Array; peak: number } {
	const all = new Int16Array(left.length * 2);
	let peak = 0;
	for (let i = 0; i < left.length; i++) {
		peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
		all[i * 2] = rounded(left[i]) * 32_767;
		all[i * 2 + 1] = rounded(right[i]) * 32_767;
	}
	return { all, peak };
}

/** The first bytes of a WAV file with two channels, before `bytes` of sound. */
export function head(bytes: number): ArrayBuffer {
	const all = new DataView(new ArrayBuffer(HEAD));
	const word = (at: number, text: string) => {
		for (let i = 0; i < 4; i++) all.setUint8(at + i, text.charCodeAt(i));
	};
	word(0, 'RIFF');
	all.setUint32(4, HEAD - 8 + bytes, true);
	word(8, 'WAVE');
	word(12, 'fmt ');
	all.setUint32(16, 16, true);
	all.setUint16(20, 1, true);
	all.setUint16(22, 2, true);
	all.setUint32(24, RATE, true);
	all.setUint32(28, RATE * 4, true);
	all.setUint16(32, 4, true);
	all.setUint16(34, 16, true);
	word(36, 'data');
	all.setUint32(40, bytes, true);
	return all.buffer;
}

/** The film's first `seconds` as a sound file, and how loud its loudest moment is (1 is full). A
 * sound that is not in `sounds` is left out. */
export async function mixed(
	cues: Cue[],
	seconds: number,
	sounds: Map<string, AudioBuffer>,
	open = opened
): Promise<{ file: Blob; peak: number }> {
	const frames = Math.max(Math.ceil(seconds * RATE), 1);
	const pieces: Int16Array[] = [];
	let peak = 0;
	for (let at = 0; at < frames; at += PIECE * RATE) {
		const long = Math.min(frames - at, PIECE * RATE);
		const [from, to] = [at / RATE, (at + long) / RATE];
		const into = open(long);
		for (const cue of cues) {
			const buffer = sounds.get(cue.sound);
			if (buffer && cue.at < to && cue.at + cue.seconds > from) placed(into, cue, buffer, from);
		}
		const done = await into.startRendering();
		const piece = numbers(done.getChannelData(0), done.getChannelData(1));
		pieces.push(piece.all);
		peak = Math.max(peak, piece.peak);
	}
	const parts = [head(frames * 4), ...pieces] as BlobPart[];
	return { file: new Blob(parts, { type: 'audio/wav' }), peak };
}
