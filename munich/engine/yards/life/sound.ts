// What is heard in a yard and nowhere else: plates behind the open window of a kitchen when it is
// time to eat, a radio in the workshop, and the blackbird on the ridge that sings in the first and
// in the last light. Steps and voices come with the people themselves (sound/asks/people.ts).
import type { Air } from '../../part';
import { type Ask, fadeAt, farFrom } from '../../sound/asks/ask';
import { chance } from '../plan';
import type { Door } from './doors';

/** Metres within which each is heard; how high the window is, and the ridge over the street. */
const EAR = { dishes: 34, radio: 30, blackbird: 110 } as const;
const [WINDOW, RIDGE] = [4.6, 1.2] as const;

/** Rises to 1 between two hours, an hour before and after. */
const between = (hour: number, a: number, b: number) =>
	Math.min(Math.max(hour - a + 1, 0), 1) * Math.min(Math.max(b + 1 - hour, 0), 1);
/** How many windows stand open for one to hear what goes on behind them. */
const OPEN = { summer: 1, spring: 0.7, autumn: 0.45, winter: 0.15 } as const;

/** When people eat: around seven, half past twelve and in the evening. */
export const mealAt = (hour: number) =>
	Math.max(0.6 * between(hour, 7, 8), between(hour, 12.3, 13.2), between(hour, 18.8, 20.3));
/** From February to July, before the sun is up and until it is quite dark. */
export function singsAt({ season, hour, night, rain }: Air): number {
	if (season !== 'spring' && season !== 'summer') return 0;
	const dusk = Math.min(Math.max(night, 0) * 3, 1) * Math.min(Math.max(1.05 - night, 0) * 4, 1);
	const awake = hour > 3.4 && hour < 22.2 ? 1 : 0;
	const lately = between(hour, 18.6, 21.4) * 0.8;
	return awake * Math.max(dusk, lately, 0.12) * Math.max(1 - 1.5 * rain, 0);
}

export function yardSounds(doors: readonly Door[]): Ask {
	return (here, say) => {
		if (here.below || here.above > 60) return;
		const { air } = here;
		const [meal, open, sings] = [mealAt(air.hour), OPEN[air.season], singsAt(air)];
		const works = between(air.hour, 8.5, 16.5);
		for (const { way, yard, at, out, sill, house } of doors) {
			if (Math.abs(at[0] - here.x) > EAR.blackbird || Math.abs(at[1] - here.z) > EAR.blackbird)
				continue;
			const [x, z] = [at[0] + out[0] * 0.5, at[1] + out[1] * 0.5];
			const far = farFrom(here, x, sill + WINDOW, z);
			const id = way.id;
			const place = { id, x, y: sill + WINDOW, z };
			if (far < EAR.dishes && chance(way, 81) < 0.55 * open && meal > 0.05)
				say({ kind: 'table', ...place, a: 1.2, louder: 8 * (meal - 1) + fadeAt(far, EAR.dishes) });
			// One or two voices that never stop: from a room, so all that is high in them is gone.
			const radio = { ...place, y: sill + 1.4, a: 1.6, b: 0.55, behind: 0.45 };
			if (far < EAR.radio && chance(way, 82) < 0.16 * open && works > 0.05)
				say({ kind: 'murmur', ...radio, louder: 10 * (works - 1) - 4 + fadeAt(far, EAR.radio) });
			if (sings < 0.05 || chance(way, 83) > 0.3 || yard.area < 120) continue;
			const top = { id, x: at[0], y: house.base + house.top + RIDGE, z: at[1] };
			const off = farFrom(here, top.x, top.y, top.z);
			if (off < EAR.blackbird)
				say({
					kind: 'blackbird',
					...top,
					a: 1,
					louder: 9 * (sings - 1) + fadeAt(off, EAR.blackbird)
				});
		}
	};
}
