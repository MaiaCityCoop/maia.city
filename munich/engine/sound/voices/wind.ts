// Wind has no sound of its own: one hears what stands in its way. Corners and eaves rush, wires and
// bare twigs whistle at a fifth of the wind's speed over their thickness, leaves strike each other.
import type { Scene } from '../scene';
import type { Tools } from '../tools';

/** Gusts, and the leaves they move, on the tree and on the ground. */
export function foliage(k: Tools) {
	const { chance, white, wander, loud, filter, due, clear, ping, ink, from, rate } = k;
	/** Three crowns, each where it stands: to the left, ahead, to the right. */
	const crowns = [51, 52, 53].map((seed, i) => ({
		seed,
		body: filter(3400, 0.45),
		thin: filter(1300, 0.7),
		ears: [0.95 - 0.36 * i, 0.23 + 0.36 * i] as const,
		late: 1.3 * i
	}));
	const db = (speed: number, base: number, power: number) =>
		loud(base + power * Math.log10(Math.max(speed, 0.2)));
	/** The wind itself comes in gusts, long ones with short ones on their back. */
	const gust = (t: number, seed: number) =>
		Math.max(1 + 0.42 * wander(t / 4.3, seed) + 0.22 * wander(t / 1.1, seed + 1), 0.15);

	const rustle = (out: readonly Float32Array[], at: number, n: number, s: Scene) => {
		for (const { seed, body, thin, ears, late } of crowns) {
			const t = at / rate - late * (4 / Math.max(s.wind, 1.5));
			const now = s.wind * gust(t, 57);
			body.tune(2700 + 120 * now + 1500 * s.dry, 0.45);
			// Leaves hang still until the wind is strong enough to turn them over.
			const level = db(now, 29, 40) * s.leaves * Math.min(Math.max(now - 0.7, 0) / 2, 1) * 1.9;
			for (let i = 0; i < n; i++) {
				const u = t + i / rate;
				const strikes = 0.45 + 0.75 * wander(u * 31, seed) * wander(u * 19, seed + 5);
				const x = body.run(white(at + i, seed)).band;
				const v = level * strikes * thin.run(x).high;
				out[0]![i]! += v * ears[0];
				out[1]![i]! += v * ears[1];
			}
		}
	};
	/** Dry leaves that the wind pushes over the stones, in little runs. */
	const skitter = (at: number, n: number, s: Scene) => {
		due(at, n, 1 / 90, 5, 59, (i, moment) => {
			const t = moment / rate;
			const heap = Math.floor(chance(i, 81) * 3);
			const run = Math.max(wander(t / 0.55, 61 + heap), 0) * (s.wind * gust(t, 57) - 2);
			if (chance(i, 82) > run * 0.28 * s.dry * (1 - s.wet)) return;
			clear();
			ping(2300 + 4200 * chance(i, 83), 0.0007 + 0.0008 * chance(i, 84), 1);
			ping(1300 + 900 * chance(i, 85), 0.0012, 0.4);
			const turn = heap * 2.1 + t * 0.12;
			const pen = from(3.5 * Math.sin(turn), -1.5, 3.5 * Math.cos(turn));
			ink(pen, moment, loud(58) * (0.2 + chance(i, 86) ** 2));
		});
	};
	return { db, gust, rustle, skitter };
}

export function wind(k: Tools & ReturnType<typeof foliage>) {
	const { white, wander, loud, filter, fill, rate, db, gust, rustle, skitter } = k;
	const sides = [41, 42].map((seed) => ({
		seed,
		rush: filter(160, 0.5),
		edge: filter(500, 0.9),
		wire: filter(700, 16),
		twig: filter(1500, 11),
		town: filter(190, 0.45),
		street: filter(640, 0.7)
	}));
	const blow = (out: readonly Float32Array[], at: number, n: number, s: Scene) => {
		const t = at / rate;
		const high = 1 + 0.9 * Math.min(Math.max(s.above - 8, 0) / 60, 1);
		const bare = (1 - s.leaves) * (s.dry > 0.5 ? 1 : 0.5);
		sides.forEach((side, e) => {
			const ear = out[e]!;
			const now = s.wind * high * gust(t + e * 0.35, 43 + e);
			side.rush.tune(80 + 32 * now, 0.5);
			side.edge.tune(240 + 62 * now, 0.9);
			side.wire.tune(50 * now, 16);
			side.twig.tune(112 * now * (1 + 0.05 * wander(t * 2.1, 47 + e)), 11);
			const rush = db(now, 7, 48) * fill(10, 150 + 50 * now) * 1.2;
			const edge = db(now, -4, 48) * fill(200, 700) * 1.4;
			const sing = Math.max(now - 7, 0) / 9;
			const wire = db(now, 2, 38) * sing * (0.5 + 0.5 * wander(t * 0.9, 45 + e)) * 9;
			const twig = db(now, 0, 38) * bare * Math.max(now - 3, 0) * 0.9;
			for (let i = 0; i < n; i++) {
				const own = white(at + i, side.seed);
				// What is slower than the head is wide reaches both ears alike.
				const both = 0.75 * white(at + i, 40) + 0.6 * own;
				ear[i]! +=
					rush * side.rush.run(both).low +
					edge * side.edge.run(own).band +
					wire * side.wire.run(own).band +
					twig * side.twig.run(own).band;
			}
		});
		if (s.leaves > 0.02) rustle(out, at, n, s);
		if (s.dry > 0.05 && s.wind > 2) skitter(at, n, s);
	};
	/** The town beyond the next corner: tyres and motors of thousands, grown into one breath. */
	const hum = (out: readonly Float32Array[], at: number, n: number, s: Scene) => {
		const t = at / rate;
		const dull = 1 - 0.55 * s.snow;
		sides.forEach((side, e) => {
			const ear = out[e]!;
			const swell = 1 + 0.16 * wander(t / 3.7, 63 + e) + 0.1 * wander(t / 0.8, 65);
			const low = loud(s.hum + 5.5) * swell * fill(20, 330) * 0.95;
			const high = loud(s.hum + 2.5) * swell * fill(300, 1300) * dull;
			for (let i = 0; i < n; i++) {
				const own = white(at + i, side.seed + 20);
				const both = 0.7 * white(at + i, 60) + 0.7 * own;
				ear[i]! += low * side.town.run(both).low + high * side.street.run(own).band;
			}
		});
	};
	return { wind: { blow, hum } };
}
export type Wind = ReturnType<typeof wind>;
