// Rain. Every drop near the listener is a drop: its size, the place it falls on and the moment are
// chance, and what it hits decides how it sounds. Far drops melt into a hiss. A drop on a puddle is
// heard twice, first the skin of the water, then a bubble that rings as high as it is small.
import type { Scene } from '../scene';
import type { Tools } from '../tools';

/** One drop, by what it falls on. */
export function landings(k: Tools) {
	const { chance, ping, puff } = k;
	/** Drops are mostly small; the few big ones make the sound. 1 is a drop of 1.5 mm. */
	const size = (i: number) => {
		const mm = 1 - Math.log(1 - 0.995 * chance(i, 21)) / 2.1;
		return Math.min(mm / 1.5, 3.2);
	};
	const onStone = (i: number, d: number) => {
		const high = (5200 - 1100 * d) * (0.7 + 0.7 * chance(i, 31));
		ping(high, 0.00045 + 0.0002 * d, 0.8);
		ping(high * 0.47, 0.0007, 0.5);
		if (d > 1.5) puff([1800, 8000], 0.0006, 0.0025, 0.12, i);
	};
	const onWater = (i: number, d: number) => {
		ping(5200 * (0.7 + 0.6 * chance(i, 32)), 0.0004, 0.4);
		// Not every drop traps air. The bubble's pitch is 3.26 m/s over its radius.
		if (chance(i, 33) > 0.45) return;
		const radius = 0.0005 + 0.0016 * chance(i, 34) ** 1.6 * d;
		const hz = 3.26 / radius;
		const later = 0.004 + 0.016 * chance(i, 35);
		ping(hz, 11 / hz, 0.85, later, 0.1 + 0.25 * chance(i, 36));
	};
	const onMetal = (i: number, d: number) => {
		// Half a dozen sills, bins and gutters stand around, each with a voice of its own.
		const thing = Math.floor(chance(i, 37) * 6);
		const base = 620 + 1500 * chance(thing, 38);
		const long = 0.012 + 0.03 * chance(thing, 39);
		[1, 1.58, 2.83, 4.1].forEach((part, n) => {
			ping(base * part, long / (1 + 0.6 * n), (0.5 * (0.4 + chance(i, 40 + n))) / (1 + 0.5 * n));
		});
		ping(6100, 0.0004, 0.3 * d);
	};
	const onCloth = (i: number, d: number) => {
		const hz = 230 + 420 * chance(i, 44);
		ping(hz, 0.006, 0.9, 0, 0.15);
		ping(hz * 2.3, 0.0028, 0.45);
		ping(3100 + 1500 * chance(i, 45), 0.0006, 0.35 * d);
	};
	const onLeaf = (i: number) => {
		const hz = 900 + 2400 * chance(i, 46);
		ping(hz, 0.0016, 0.6);
		puff([1200, 5000], 0.0008, 0.003, 0.16, i);
	};
	return { size, onStone, onWater, onMetal, onCloth, onLeaf };
}

/** Water that runs in pipes, and all the rain that is too far to be told apart. */
export function streams(k: Tools) {
	const { chance, white, wander, loud, filter, due, clear, ping, ink, from } = k;
	/** A downpipe runs full of air and water, a few steps off, always in the same place. */
	const gurgle = (at: number, n: number, s: Scene) => {
		const [cx, cz] = [Math.round(s.x / 14), Math.round(s.z / 14)];
		const pipe = cx * 131 + cz * 977;
		const [dx, dz] = [
			(cx + chance(pipe, 1) - 0.5) * 14 - s.x,
			(cz + chance(pipe, 2) - 0.5) * 14 - s.z
		];
		const [sin, cos] = [Math.sin(s.yaw), Math.cos(s.yaw)];
		due(at, n, 1 / 46, 6, pipe, (i, moment) => {
			if (chance(i, 51) > s.rain * (0.75 + 0.5 * wander(moment / k.rate / 0.7, pipe))) return;
			const hz = 260 + 900 * chance(i, 52) ** 2;
			clear();
			ping(hz, 9 / hz, 1, 0, 0.35 * chance(i, 53));
			ping(410 + 40 * chance(pipe, 3), 0.018, 0.25);
			const pen = from(dx * cos + dz * sin, -1.3, dx * sin - dz * cos);
			ink(pen, moment, loud(52) * (0.4 + chance(i, 54)));
		});
	};
	const sides = [31, 32].map((seed) => ({
		seed,
		air: filter(2300, 0.35),
		top: filter(7600, 0.6),
		roof: filter(420, 0.8)
	}));
	/** All the drops that are too far to be told apart. */
	const hiss = (out: readonly Float32Array[], at: number, n: number, s: Scene) => {
		if (s.rain < 0.004) return;
		const t = at / k.rate;
		sides.forEach(({ seed, air, top, roof }, e) => {
			const ear = out[e]!;
			// Rain comes in sheets: the harder the wind, the more it swells and thins.
			const sheets = 1 + (0.08 + 0.3 * Math.min(s.wind / 15, 1)) * wander(t / 1.7 + e * 0.3, seed);
			const level = loud(51 + 16.5 * s.rain) * sheets * s.rain ** 0.5;
			for (let i = 0; i < n; i++) {
				const x = white(at + i, seed) + 0.35 * white(at + i, 33);
				air.run(x);
				const far = top.run(air.band).low;
				ear[i]! += level * (2.1 * far + 1.6 * roof.run(x).band);
			}
		});
	};
	return { gurgle, hiss };
}

export function rain(k: Tools & ReturnType<typeof landings> & ReturnType<typeof streams>) {
	const {
		chance,
		loud,
		due,
		clear,
		ink,
		from,
		size,
		onStone,
		onWater,
		onMetal,
		onCloth,
		onLeaf,
		gurgle,
		hiss
	} = k;
	/** Metres within which drops can be told apart: 3400 a second of them in the heaviest rain. */
	const FAR = 9;
	const EAR = 1.6;
	/** The drops of these samples. */
	const drops = (at: number, n: number, s: Scene) => {
		if (s.rain < 0.004 || s.under > 0.5) return;
		const strong = 0.35 + 0.75 * s.rain;
		const puddles = 0.34 * s.wet;
		// A thread that can bear less makes fewer drops, each a little louder.
		const most = s.fine.drops;
		const fuller = Math.sqrt(3400 / most);
		due(at, n, 1 / most, 9, 7, (i, moment) => {
			const share = chance(i, 22) / Math.max(s.rain, 1e-3);
			if (share > 1) return;
			const d = size(i) * strong;
			clear();
			let up = -EAR;
			let away = FAR * Math.sqrt(chance(i, 23));
			const on = chance(i, 24);
			if (chance(i, 25) < s.cloth * 0.34) {
				onCloth(i, d * 0.55);
				[up, away] = [0.35, 0.45 * chance(i, 26)];
			} else if (s.open < 0.5) return;
			else if (on < 0.05 * s.metal) {
				onMetal(i, d);
				up = 1;
			} else if (on > 1 - 0.55 * s.leaves) {
				onLeaf(i);
				up = 3 + 3 * chance(i, 27);
			} else if (on < 0.05 + puddles) onWater(i, d);
			else onStone(i, d);
			const turn = 6.2832 * chance(i, 28);
			// A drop's blow grows with its weight and its speed, about as d to the power of 2.2.
			const height = loud(61) * fuller * d ** 2.2;
			ink(from(away * Math.sin(turn), up, away * Math.cos(turn)), moment, height);
		});
		if (s.open > 0.5) gurgle(at, n, s);
	};
	return { rain: { drops, hiss } };
}
export type Rain = ReturnType<typeof rain>;
