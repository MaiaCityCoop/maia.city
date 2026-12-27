// What every generator of sound is made with: chance, noise, filters and a sheet to draw a short
// sound on. The text of these functions also runs on the sound thread, where there are no other
// files (text.ts), so each uses nothing but its argument, Math and what stands inside it.

export type Rate = { rate: number };

/** Chance that is always the same: noise is a function of the sample's own number, never rolled. */
export function dice() {
	const mix = (n: number, salt: number) => {
		let h = Math.imul(n | 0, 0x9e3779b1) ^ Math.imul((salt + 1) | 0, 0x85ebca6b);
		h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
		h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
		return h ^ (h >>> 15);
	};
	const chance = (n: number, salt = 0) => (mix(n, salt) >>> 0) / 4294967296;
	/** White noise from -1 to 1. */
	const white = (i: number, seed: number) => mix(i, seed) / 2147483648;
	/** Wanders smoothly between -1 and 1 and takes about one turn in each whole step of `t`. */
	const wander = (t: number, seed: number) => {
		const i = Math.floor(t);
		const f = t - i;
		const a = mix(i, seed) / 2147483648;
		return a + (mix(i + 1, seed) / 2147483648 - a) * f * f * (3 - 2 * f);
	};
	/** Loudness in decibels, as a sound level meter shows it, to a height of the wave. */
	const loud = (db: number) => 10 ** ((db - 94) / 20);
	return { chance, white, wander, loud };
}
export type Dice = Rate & ReturnType<typeof dice>;

export function filters(k: Dice) {
	const { rate } = k;
	/** The share a one-pole filter takes over of each new sample. */
	const pole = (hz: number) => 1 - Math.exp((-6.2832 * Math.min(hz, rate * 0.45)) / rate);
	/**
	 * Low, band and high at once, and it may be tuned while it runs. The band has height 1 at its
	 * middle whatever its width `q`.
	 */
	const filter = (hz: number, q = 0.7) => {
		let [a, b, a1, a2, a3, w] = [0, 0, 0, 0, 0, 1];
		const f = { low: 0, band: 0, high: 0, tune, run };
		function tune(to: number, sharp: number): void {
			const g = Math.tan((Math.PI * Math.min(Math.max(to, 5), rate * 0.45)) / rate);
			w = 1 / sharp;
			a1 = 1 / (1 + g * (g + w));
			a2 = g * a1;
			a3 = g * a2;
		}
		function run(x: number): typeof f {
			const v3 = x - b;
			const v1 = a1 * a + a2 * v3;
			const v2 = b + a2 * a + a3 * v3;
			a = 2 * v1 - a;
			b = 2 * v2 - b;
			f.low = v2;
			f.band = w * v1;
			f.high = x - w * v1 - v2;
			return f;
		}
		tune(hz, q);
		return f;
	};
	/** How much louder white noise must be before a band of it is as loud as all of it was. */
	const fill = (low: number, high: number) =>
		1.73 / Math.sqrt(Math.max(high - low, 20) / (rate / 2));
	/**
	 * Calls `fire` for whatever begins in these samples when it happens every so many seconds, each
	 * at a moment of its own: `spread` 0 is a clock, 1 uneven, 8 as chance would have it.
	 */
	const due = (
		at: number,
		n: number,
		every: number,
		spread: number,
		seed: number,
		fire: (count: number, moment: number) => void
	) => {
		const per = every * rate;
		const last = Math.floor((at + n) / per);
		for (let i = Math.ceil(at / per - spread) - 1; i <= last; i++) {
			const moment = Math.floor((i + spread * k.chance(i, seed)) * per);
			if (moment >= at && moment < at + n) fire(i, moment);
		}
	};
	return { pole, filter, fill, due };
}
export type Filters = Dice & ReturnType<typeof filters>;

/** Something a short sound can be written into, beginning at a sample of the film's own clock. */
export type Pen = { put(at: number, wave: Float32Array, n: number, gain: number): void };

/** One sheet on which a short sound is drawn before it is put in its place, once for each ear. */
export function sketches(k: Filters) {
	const { rate, white, pole, fill } = k;
	const wave = new Float32Array(Math.ceil(rate * 1.6));
	const sheet = { wave, long: 0 };
	const clear = () => {
		wave.fill(0, 0, sheet.long);
		sheet.long = 0;
	};
	const reach = (from: number, seconds: number) => {
		const first = Math.min(Math.floor(from * rate), wave.length - 2);
		const last = Math.min(first + Math.ceil(seconds * rate), wave.length);
		sheet.long = Math.max(sheet.long, last);
		return [first, last] as const;
	};
	/** Something that rings: a tone that dies to a third in `fade` seconds; `bend` lifts it. */
	const ping = (hz: number, fade: number, height: number, from = 0, bend = 0) => {
		if (hz > rate * 0.45 || hz < 10) return;
		const [first, last] = reach(from, fade * 6);
		const r = Math.exp(-1 / (fade * rate));
		const w = (6.2832 * hz) / rate;
		if (bend) {
			for (let i = first, turn = 0, e = height, up = 1; i < last; i++, e *= r, up *= r) {
				turn += w * (1 + bend * (1 - up));
				wave[i]! += e * Math.sin(turn);
			}
			return;
		}
		const c = 2 * r * Math.cos(w);
		const d = r * r;
		for (let i = first, y1 = 0, y2 = (-height * Math.sin(w)) / r; i < last; i++) {
			wave[i]! += y1;
			const y = c * y1 - d * y2;
			y2 = y1;
			y1 = y;
		}
	};
	/** A puff of noise between two pitches that swells in `rise` seconds and dies in `fade`. */
	const puff = (
		band: readonly [number, number],
		rise: number,
		fade: number,
		height: number,
		seed: number,
		from = 0
	) => {
		const [low, high] = band;
		const [first, last] = reach(from, rise * 2 + fade * 6);
		const [l, h] = [pole(low), pole(high)];
		const [r, s] = [Math.exp(-1 / (fade * rate)), Math.exp(-1 / (rise * rate))];
		const full = height * fill(low, high) * 1.25;
		let [a, b, c, e, up] = [0, 0, 0, full, 1];
		for (let i = first; i < last; i++) {
			const x = white(i, seed);
			a += h * (x - a);
			b += h * (a - b);
			c += l * (b - c);
			up *= s;
			wave[i]! += (b - c) * e * (1 - up);
			e *= r;
		}
	};
	/** Adds a tone that turns evenly from one angle to another over samples `from` to `to`. */
	const tone = (from: number, to: number, a0: number, a1: number, height: number) => {
		const w = (a1 - a0) / (to - from);
		const c = 2 * Math.cos(w);
		for (let i = from, y = height * Math.sin(a0), y1 = height * Math.sin(a0 - w); i < to; i++) {
			wave[i]! += y;
			const next = c * y - y1;
			y1 = y;
			y = next;
		}
	};
	/** Puts the drawn sound in its place. */
	const ink = (pen: Pen, at: number, gain = 1) => pen.put(at, wave, sheet.long, gain);
	return { sheet, clear, ping, puff, tone, ink };
}
export type Sketches = Filters & ReturnType<typeof sketches>;

export type Ears = {
	left: number;
	right: number;
	/** What the walls around get to hear. */
	room: number;
	lateL: number;
	lateR: number;
	/** The highest pitch that still arrives, in hertz, at each ear and at the walls. */
	cutL: number;
	cutR: number;
	cut: number;
	far: number;
};

/** From a place to what two ears hear of it: how loud, how late and how dull. */
export function listening(k: Sketches) {
	const { rate, pole } = k;
	const air = { snow: 0, reach: 20, edge: 12, talkers: 11 };
	const newEars = (): Ears => ({
		...{ left: 0, right: 0, room: 0, lateL: 0, lateR: 0, cutL: 0, cutR: 0, cut: 0, far: 0 }
	});
	/** Metres to the right, up and ahead; `behind` 1 is behind a wall. */
	const hear = (right: number, up: number, ahead: number, behind: number, out: Ears): Ears => {
		const far = Math.max(Math.sqrt(right * right + up * up + ahead * ahead), 0.35);
		const side = right / far;
		const back = Math.max(-ahead / far, 0);
		const { snow, reach, edge } = air;
		// Fresh snow swallows what runs along the ground, the high pitches most.
		const lost = 10 ** (-(9 * behind + 6 * snow * Math.min(far / 40, 1)) / 20);
		const gain = (0.85 * lost) / far;
		let cut = (19000 / (1 + far / 85) / (1 + (snow * far) / 30)) * (1 - 0.35 * back);
		cut *= (900 / Math.max(cut, 900)) ** behind;
		out.far = far;
		out.left = gain * Math.sqrt(1 - 0.72 * side);
		out.right = gain * Math.sqrt(1 + 0.72 * side);
		// Inside the room the walls answer nearly alike wherever it sounds. What sounds beyond it
		// they can only answer by as much as arrives.
		const beyond = (far / (1.5 * reach)) ** 4;
		const answer = (1 / (1 + far / reach) + (beyond * edge) / far) / (1 + beyond);
		out.room = lost * (1 - 0.6 * snow) * answer;
		const around = 0.000255 * rate * (Math.asin(side) + side);
		out.lateL = (far / 343) * rate + Math.max(around, 0);
		out.lateR = (far / 343) * rate + Math.max(-around, 0);
		out.cut = cut;
		out.cutL = Math.min(cut, side > 0 ? 3200 + 15000 * (1 - side) : 19000);
		out.cutR = Math.min(cut, side < 0 ? 3200 + 15000 * (1 + side) : 19000);
		return out;
	};
	const SIZE = 1 << 17;
	const MASK = SIZE - 1;
	/** What is still to be heard: both ears and the room, each a ring longer than any delay. */
	const strip = [new Float32Array(SIZE), new Float32Array(SIZE), new Float32Array(SIZE)] as const;
	const add = (
		ring: Float32Array,
		at: number,
		wave: Float32Array,
		n: number,
		gain: number,
		cut: number
	) => {
		const p = pole(cut);
		for (let i = 0, y = 0; i < n; i++) {
			y += p * (wave[i]! - y);
			ring[(at + i) & MASK]! += gain * y;
		}
	};
	const ears = newEars();
	/** A pen that writes for the two ears of whoever listens, from a place around them. */
	const from = (right: number, up: number, ahead: number, behind = 0): Pen => {
		hear(right, up, ahead, behind, ears);
		return near;
	};
	const near: Pen = {
		put(at, wave, n, gain) {
			const most = Math.min(n, SIZE - 60000);
			const late = (v: number) => at + Math.min(Math.floor(v), 58000);
			add(strip[0], late(ears.lateL), wave, most, gain * ears.left, ears.cutL);
			add(strip[1], late(ears.lateR), wave, most, gain * ears.right, ears.cutR);
			add(strip[2], late(ears.lateL), wave, most, gain * ears.room, ears.cut);
		}
	};
	return { air, hear, newEars, strip, from, MASK };
}
export type Tools = Sketches & ReturnType<typeof listening>;
