// Everything one hears, put together for two ears and for the walls around them. It knows nothing
// of a browser: the sound thread and the tool that writes files both turn this one crank.
import type { Heard, Rows, Under } from './rows';
import type { Scene } from './scene';
import type { Slots } from './slots';
import type { Tools } from './tools';
import type { Bells, Toll } from './voices/bells';
import type { Life } from './voices/life';
import type { Rain } from './voices/rain';
import type { Steps } from './voices/steps';
import type { WaterSounds } from './voices/water';
import type { Wind } from './voices/wind';

/** One word to the mixer: the air and the place, the sources in rows, the bells. */
export type Told = {
	scene: Scene;
	held: Float32Array;
	holds: number;
	struck: Float32Array;
	strikes: number;
	tolls: Toll[];
};
type Parts = Tools & Slots & Rain & Wind & Steps & WaterSounds & Life & Bells;
type Lists = {
	rows: Rows;
	kinds: readonly Heard[];
	grounds: readonly Under[];
	layout: { wide: number; at: Record<string, number> };
};
type Kit = Parts &
	Lists &
	ReturnType<typeof covers> &
	ReturnType<typeof loudness> &
	ReturnType<typeof seams> &
	ReturnType<typeof strikers>;

type Three = readonly Float32Array[];

/** What walls and water do to all there is to hear. */
export function covers(k: Tools) {
	const { pole, filter, loud, strip, MASK } = k;
	const deep = [filter(420, 0.6), filter(420, 0.6)];
	const walled = [0, 0, 0, 0];
	/** Behind closed doors only the low part of the street comes through the walls. */
	const muffle = (beds: Three, dry: Three, n: number, s: Scene) => {
		const p = pole(19000 * (260 / 19000) ** (1 - s.open));
		const gain = loud(94 - 17 * (1 - s.open));
		for (let e = 0; e < 2; e++) {
			let [y, z] = [walled[e]!, walled[e + 2]!];
			const [bed, to] = [beds[e]!, dry[e]!];
			for (let i = 0; i < n; i++) {
				y += p * (bed[i]! - y);
				z += p * (y - z);
				to[i]! += gain * (s.open > 0.98 ? bed[i]! : z);
			}
			walled[e] = y;
			walled[e + 2] = z;
		}
	};
	/** With the ears under water everything is dull, near and without a side. */
	const sink = (dry: Three, n: number, under: number) => {
		const [l, r, w] = dry as [Float32Array, Float32Array, Float32Array];
		for (let i = 0; i < n; i++) {
			const both = (l[i]! + r[i]!) * 0.5;
			const low = deep[1]!.run(deep[0]!.run(both).low).low * 0.9;
			l[i]! += (low - l[i]!) * under;
			r[i]! += (low - r[i]!) * under;
			w[i]! *= 1 - under;
		}
	};
	/** Adds what is due by now from the strip that all short sounds are written on. */
	const pour = (dry: Three, at: number, n: number) => {
		for (let e = 0; e < 3; e++) {
			const [from, to] = [strip[e]!, dry[e]!];
			for (let i = 0; i < n; i++) {
				const j = (at + i) & MASK;
				to[i]! += from[j]!;
				from[j] = 0;
			}
		}
	};
	return { muffle, sink, pour };
}

/** The ears, which turn everything up or down, and the swell with which a jump begins. */
export function loudness(k: Tools) {
	const { rate, loud } = k;
	let ear = 1;
	let fade = 0;
	/** Begins anew somewhere else: at once, or out of silence. */
	const begin = (db: number, now: boolean) => {
		ear = loud(94 + db);
		fade = now ? 1 : 0;
	};
	/** As loud as the ears make it right now; how they get used to things is worked out before. */
	const finish = (dry: Three, n: number, s: Scene) => {
		const goal = loud(94 + s.ear);
		const slow = 1 - Math.exp(-n / (0.04 * rate));
		const next = ear + (goal - ear) * slow;
		const swell = Math.min(fade + (n / rate) * 18, 1);
		const [g0, g1] = [ear * fade, next * swell];
		for (const a of dry) for (let i = 0; i < n; i++) a[i]! *= g0 + ((g1 - g0) * i) / n;
		ear = next;
		fade = swell;
	};
	return { begin, finish };
}

/** Hands whatever begins and is over to those who draw it. */
export function strikers(k: Parts & Lists) {
	const { loud } = k;
	/** Steps, knocks, calls: whatever begins and is over. */
	const struck = (told: Told, at: number, n: number, since: number) => {
		const { struck: list, strikes } = told;
		const { wide, at: A } = k.layout;
		for (let i = 0; i < strikes; i++) {
			const r = list.subarray(i * wide, i * wide + wide);
			const kind = k.kinds[r[A.kind!]!]!;
			const pen = k.from(r[A.right!]!, r[A.up!]!, r[A.ahead!]!, r[A.behind!]!);
			const height = loud(k.levelOf(kind) + r[A.louder!]!);
			const when = [at, n, since] as const;
			if (kind === 'step') k.steps.walk(pen, when, r.subarray(A.a), r[A.id!]!, height);
			else if (kind === 'oar') k.water.row(pen, when, r.subarray(A.a), r[A.id!]!, height);
			else k.life.call(kind, pen, when, r.subarray(A.a), r[A.id!]!, height);
		}
	};
	return { struck };
}

/** Where a film cuts, the last three milliseconds of the old place fade under the new one's. */
export function seams() {
	const BLOCK = 128;
	const old = [0, 1, 2].map(() => new Float32Array(BLOCK));
	/** How much of it is still to be heard. */
	let left = 0;
	const keep = (dry: Three) => {
		for (const [e, a] of old.entries()) a.set(dry[e]!);
		left = BLOCK;
	};
	const fade = (dry: Three, n: number) => {
		const from = BLOCK - left;
		const m = Math.min(n, left);
		for (const [e, a] of old.entries())
			for (let i = 0; i < m; i++) {
				const rest = (left - i) / BLOCK;
				dry[e]![i] = dry[e]![i]! * (1 - rest) + a[from + i]! * rest;
			}
		left -= m;
	};
	return { seam: { keep, fade } };
}

export function mixer(k: Kit) {
	const { rate, strip, air, slots, rain, wind, bells, muffle, sink, pour, struck, seam } = k;
	const { begin, finish } = k;
	const BLOCK = 128;
	const row = () => new Float32Array(BLOCK);
	const dry = [row(), row(), row()] as const;
	const beds = [row(), row()] as const;
	let told: Told | null = null;
	let [at, toldAt] = [0, 0];
	/** The film's second of the last word, samples the film is ahead, and samples to the next word. */
	let [heard, lag, span] = [0, 0, 1];

	/** Leaves a place without a click: its next three milliseconds fade under the new ones. */
	const leave = (ear: number, now: boolean) => {
		if (told) {
			block(BLOCK);
			at -= BLOCK;
			seam.keep(dry);
		}
		for (const ring of strip) ring.fill(0);
		begin(ear, now);
	};

	/**
	 * A word for the film's second in it. Where the film cuts to another second, the sound jumps
	 * there; where it cuts to another place, `scene.cut`, only the clock runs on. While it runs, the
	 * sound's own clock is trusted, for pictures come late and uneven; only the bells, which strike
	 * by the town's clock, are told by how much the two differ.
	 */
	const tell = (word: Told, now = false): void => {
		const { time } = word.scene;
		const wanted = Math.round(time * rate);
		const gone = told ? time - heard : -1;
		const fresh = gone < 0 || gone > 0.6;
		const cut = fresh || word.scene.cut;
		if (cut) leave(word.scene.ear, now || !fresh);
		if (fresh) {
			at = wanted;
			lag = 0;
		} else if (Math.abs(wanted - at - lag) > 0.05 * rate) lag = wanted - at;
		heard = time;
		told = word;
		toldAt = at;
		span = Math.max(word.scene.span * rate, 1);
		const { snow, reach, edge, fine } = word.scene;
		Object.assign(air, { snow, reach, edge, talkers: fine.talkers });
		bells.tell(word.tolls, lag / rate);
		slots.tell(word.held, word.holds, span / rate, cut);
	};
	/** The next samples: left, right, and what the walls hear. */
	const render = (left: Float32Array, right: Float32Array, room: Float32Array, n: number): void => {
		const out = [left, right, room];
		for (let from = 0; from < n; from += BLOCK) {
			const m = Math.min(BLOCK, n - from);
			block(m);
			for (let e = 0; e < 3; e++) out[e]!.set(m === BLOCK ? dry[e]! : dry[e]!.subarray(0, m), from);
		}
	};
	const block = (n: number) => {
		for (const a of dry) a.fill(0);
		if (!told) return;
		const s = told.scene;
		for (const a of beds) a.fill(0);
		struck(told, at, n, (at - toldAt) / rate);
		rain.drops(at, n, s);
		rain.hiss(beds, at, n, s);
		wind.blow(beds, at, n, s);
		wind.hum(beds, at, n, s);
		slots.play(dry, at, n, Math.min((at + n - toldAt) / span, 1));
		muffle(beds, dry, n, s);
		pour(dry, at, n);
		if (s.under > 0.01) sink(dry, n, s.under);
		finish(dry, n, s);
		seam.fade(dry, n);
		at += n;
	};
	const stop = () => void (told = null);
	return { mix: { tell, render, stop, second: () => at / rate, voices: slots.size } };
}
export type Mix = ReturnType<typeof mixer>['mix'];
