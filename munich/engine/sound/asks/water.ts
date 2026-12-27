// What the water does at its edges: it laps at the shore and under the piers, boats knock at their
// posts, oars dip in the stroke of the picture, the birds of the lake call, the wave roars.
import type { Flocks } from '../../lake/life/flocks';
import { newHere, whereIs } from '../../lake/life/ways/track';
import { HIRE, LEVEL, SHORE } from '../../lake/place';
import { chance } from '../../people/random';
import type { Fleet } from '../../play/boats/lake/fleet';
import { newFloat } from '../../play/boats/lake/float';
import { BEAT } from '../../play/boats/ride/strokes';
import { WAVE } from '../../water/wave';
import { type Ask, fadeAt } from './ask';

/** The wave under the bridge: heard along the whole street. */
export const waveSound: Ask = (here, say) => {
	const [x, z] = WAVE.at;
	if (Math.hypot(x - here.x, z - here.z) > 320 || here.below) return;
	// Nobody has given the height of the stream to the ear; it lies about 3 m under the bridge.
	const y = here.y - here.above - 3;
	const louder = fadeAt(Math.hypot(x - here.x, z - here.z), 320);
	say({ kind: 'fall', id: 1, x, y, z: z - 2, a: 1, louder });
};

/** Water falling into basins, wherever the map has a fountain. */
export const fountainSounds =
	(places: readonly { x: number; z: number }[], ground: (x: number, z: number) => number): Ask =>
	(here, say) => {
		// In winter they are boarded up.
		if (here.below || here.air.season === 'winter') return;
		places.forEach(({ x, z }, id) => {
			const far = Math.hypot(x - here.x, z - here.z);
			if (far > 120) return;
			const louder = fadeAt(far, 120);
			say({ kind: 'fountain', id, x, y: ground(x, z) + 0.8, z, a: 0.6, louder });
		});
	};

const BANK = 9;
/** The lake's edge: small waves every few metres, stronger with the wind; wood where boats lie. */
export const shoreSounds: Ask = (here, say) => {
	if (Math.hypot(here.x - 1540, here.z + 2465) > 420 || here.air.snow > 0.9) return;
	const strong = Math.min(0.22 + here.air.wind * 0.07, 1);
	let run = 0;
	for (let i = 0; i < SHORE.length; i++) {
		const [x, z] = SHORE[i]!;
		const [px, pz] = SHORE[(i + SHORE.length - 1) % SHORE.length]!;
		run += Math.hypot(x - px, z - pz);
		if (run < BANK) continue;
		run = 0;
		if (Math.hypot(x - here.x, z - here.z) < 26)
			say({ kind: 'lap', id: i, x, y: LEVEL, z, a: strong, b: 1 });
	}
	HIRE.moorings.forEach(({ x, z }, i) => {
		if (i % 2 || Math.hypot(x - here.x, z - here.z) > 45) return;
		say({ kind: 'wood', id: i, x, y: LEVEL + 0.2, z, a: strong });
		say({ kind: 'lap', id: 5000 + i, x, y: LEVEL, z, a: strong, b: 2 });
	});
};

export function boatSounds(fleet: Fleet): Ask {
	const float = newFloat();
	return (here, say) => {
		fleet.rounds.forEach((r, i) => {
			if (r.kind !== 'row' || r.crew === 'asleep') return;
			fleet.at(i, here.time, float);
			if (Math.hypot(float.x - here.x, float.z - here.z) > 90 || fleet.speed < 0.12) return;
			const stroke = { a: 1 / BEAT, b: here.time / BEAT + strokeFrom(i) };
			const level = { y: LEVEL + 0.1, louder: 6 * Math.min(fleet.speed / 0.6 - 1, 0) };
			say({ kind: 'oar', id: i, x: float.x, z: float.z, ...level, ...stroke });
		});
	};
}
/** Share of the stroke at second 0: the same sum as `own` in play/boats/lake/outing.ts. */
const strokeFrom = (boat: number) => chance(boat, 92);

/** The flocks call from where most of them are. */
export function flockSounds(flocks: Flocks): Ask {
	const spot = newHere();
	const kindOf = flocks.kinds.map((k) => {
		if (k.name.includes('greylag')) return 'goose' as const;
		return /drake|hen/.test(k.name) ? ('duck' as const) : null;
	});
	return (here, say) => {
		if (Math.hypot(here.x - 1540, here.z + 2465) > 520) return;
		for (const kind of ['goose', 'duck'] as const) {
			const sum = { x: 0, z: 0, n: 0 };
			flocks.birds.forEach((bird, i) => {
				// One in three is asked; a flock stays together.
				if (i % 3 || kindOf[bird.kind] !== kind) return;
				whereIs(bird.track, here.time, spot);
				const w = 1 / (Math.hypot(spot.x - here.x, spot.z - here.z) + 12) ** 2;
				sum.x += spot.x * w;
				sum.z += spot.z * w;
				sum.n += w;
			});
			if (!sum.n) continue;
			const awake = here.air.night > 0.7 ? -12 : 0;
			const at = { x: sum.x / sum.n, y: LEVEL + 0.4, z: sum.z / sum.n };
			say({ kind, id: 1, ...at, a: kind === 'goose' ? 4 : 5, louder: awake });
		}
	};
}
