// Thunder for every stroke of lightning, as late as it is far: three seconds for a kilometre.
import { noStroke, strokeAt } from '../../sky/lightning';
import type { Ask } from './ask';

/** Seconds between two strokes at most, as in sky/lightning.ts, and how long thunder rolls. */
const [EVERY, ROLLS] = [5.2, 20] as const;
const STEP = 0.02;
/** Metres over the ear from which it is heard. */
const HIGH = 25;

/** When the stroke of one round begins, or NaN when that round has none. */
export function strokeOf(round: number, storm: number, out = noStroke()): number {
	const from = round * EVERY;
	for (let t = 0; t < EVERY; t += STEP * 4) {
		if (strokeAt(from + t, storm, out).power <= 0) continue;
		let [dark, lit] = [Math.max(t - STEP * 4, 0), t];
		while (lit - dark > 0.002) {
			const half = (dark + lit) / 2;
			if (strokeAt(from + half, storm, out).power > 0) lit = half;
			else dark = half;
		}
		strokeAt(from + lit, storm, out);
		return from + lit;
	}
	return Number.NaN;
}

export function thunderSounds(stormOf: (here: Parameters<Ask>[0]) => number): Ask {
	const known = new Map<string, { at: number; x: number; z: number; bolt: boolean }>();
	const stroke = noStroke();
	return (here, say) => {
		const storm = stormOf(here);
		if (storm < 0.05 || here.below) return;
		const now = Math.floor(here.time / EVERY);
		// The farthest is five kilometres away: fifteen seconds until one hears it.
		for (let n = now - 7; n <= now; n++) {
			const key = `${n},${storm.toFixed(2)}`;
			let s = known.get(key);
			if (!s) {
				const at = strokeOf(n, storm, stroke);
				s = { at, x: stroke.x, z: stroke.z, bolt: stroke.bolt };
				if (known.size > 64) known.clear();
				known.set(key, s);
			}
			const far = Math.hypot(s.x, s.z);
			const age = here.time - s.at - far / 343;
			if (!(age > -0.5 && age < ROLLS)) continue;
			// It comes from high up and from all over that side of the sky, from a place near enough for
			// a ring to hold it; what it needs from there to the ear is taken off its long way.
			const near = 80 / far;
			const late = Math.hypot(80, HIGH) / 343;
			const km = far / 1000;
			say({
				...{ kind: 'thunder', id: ((n % 9973) + 9973) % 9973 },
				...{ x: here.x + s.x * near, y: here.y + HIGH, z: here.z + s.z * near },
				...{ a: age + late, b: km, louder: s.bolt ? 16 : 13 }
			});
		}
	};
}
