// Turns the crank without a browser: tells the mixer what a score says fifty times a second, takes
// what comes out, and adds the rooms' answers.
import { echoOf, type RoomName, ROOMS } from './echo';
import { bend } from './bend';
import { fold } from './fft';
import { newMix } from './kit';
import type { Told } from './mixer';
import { settle } from './sources';

/** What sounds at a second. Asked in order, a fiftieth of a second apart. */
export type Score = {
	about: string;
	lasts: number;
	/** True when its ears have already got used to how loud it is. */
	settled?: boolean;
	at(time: number): Told;
};
export type Taken = {
	left: Float32Array;
	right: Float32Array;
	/** Both ears together before the ears got used to anything: 1 is 94 decibels. */
	near: Float32Array;
};

export const TELL = 0.02;
/** Seconds played before the first one kept, so that every tail and filter is where it belongs. */
const BEFORE = 1.2;
/** And seconds before that in which only the ears get used to how loud it is. */
const EARS = 9;

export function render(
	score: Score,
	{ from = 0, seconds = score.lasts, rate = 48000, echo = true, bent = true } = {}
): Taken {
	const mix = newMix(rate);
	const step = Math.round(TELL * rate);
	const first = Math.floor((from - BEFORE) / TELL);
	const lead = Math.round(from * rate) - first * step;
	const total = lead + Math.round(seconds * rate);
	const [left, right, near] = [0, 1, 2].map(() => new Float32Array(total)) as [
		Float32Array,
		Float32Array,
		Float32Array
	];
	const wet = new Map<string, Float32Array>();
	const l = new Float32Array(step);
	const r = new Float32Array(step);
	const w = new Float32Array(step);
	let ear = Number.NaN;
	const listen = (time: number) => {
		const word = score.at(time);
		const used = Number.isNaN(ear) || score.settled;
		ear = used ? word.scene.ear : settle(ear, word.scene.ear, TELL);
		word.scene.ear = ear;
		return word;
	};
	for (let i = Math.round(-EARS / TELL); i < 0; i++) listen((first + i) * TELL);
	for (let i = 0; i * step < total; i++) {
		const word = listen((first + i) * TELL);
		word.scene.span = TELL;
		mix.tell(word, true);
		mix.render(l, r, w, step);
		const [at, n] = [i * step, Math.min(step, total - i * step)];
		left.set(l.subarray(0, n), at);
		right.set(r.subarray(0, n), at);
		const back = 10 ** (-word.scene.ear / 20);
		for (let j = 0; j < n; j++) near[at + j] = ((l[j]! + r[j]!) / 2) * back;
		let send = wet.get(word.scene.room);
		if (!send) wet.set(word.scene.room, (send = new Float32Array(total)));
		send.set(w.subarray(0, n), at);
	}
	if (echo)
		for (const [room, send] of wet) {
			if (!(room in ROOMS)) continue;
			const answer = echoOf(room as RoomName, rate);
			fold(send, answer.left, left);
			fold(send, answer.right, right);
		}
	// A film is brought to its level first, and only then bent, see level.ts.
	if (bent) for (const a of [left, right]) for (let i = 0; i < total; i++) a[i] = bend(a[i]!);
	return { left: left.slice(lead), right: right.slice(lead), near: near.slice(lead) };
}
