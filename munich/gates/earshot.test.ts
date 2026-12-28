// Whoever listens to the city asks where people are, every frame. Most of them are much too far
// away to be there in the next one, so they are left alone until they could have come.
import { expect, test } from 'bun:test';
import { type Here, Spare } from '../engine/sound/asks/ask';
import { peopleSounds } from '../engine/sound/asks/people';
import { quietCity } from '../engine/sound/scenes/shot';
import type { Source } from '../engine/sound/sources';
import { airFor } from '../engine/air';
import { DAY, sunAt } from '../engine/sun';

const air = airFor('summer', 'clear', 14.4, sunAt(DAY.summer, 14.4));
/** Along the middle of the city at the pace of a bicycle, and once back in a leap. */
const hereAt = (f: number): Here => ({
	...{ x: f < 900 ? -100 + f * 0.1 : -300, y: 1.7, z: 20, above: 1.7 },
	...{ time: 25 + f / 60, air, below: false, inside: false, shows: () => true }
});

test('who has listened all the time hears what somebody hears who begins now, asking far less', () => {
	const { people } = quietCity();
	let asked = 0;
	const real = people.whereIs.bind(people);
	people.whereIs = (...all) => {
		asked++;
		return real(...all);
	};
	const heard = (ask: ReturnType<typeof peopleSounds>, f: number) => {
		const all: Source[] = [];
		ask(hereAt(f), (source) => all.push({ ...source }));
		return all;
	};
	const listening = peopleSounds(people);
	let [mine, fresh, sounds] = [0, 0, 0];
	for (let f = 0; f < 1000; f++) {
		asked = 0;
		const now = heard(listening, f);
		mine += asked;
		if (f % 50) continue;
		asked = 0;
		expect(now).toEqual(heard(peopleSounds(people), f));
		fresh += asked * 50;
		sounds += now.length;
	}
	expect(sounds).toBeGreaterThan(200);
	expect(mine).toBeLessThan(fresh * 0.6);
}, 120_000);

test('somebody who was not looked at for a while is not kept waiting for it', () => {
	const spare = new Spare(1, 2);
	const at = (time: number) => spare.begin({ ...hereAt(0), time });
	at(0);
	expect(spare.due(0)).toBe(true);
	spare.keep(0, 10);
	at(2);
	expect(spare.due(0)).toBe(false);
	// Nobody asks for four seconds, and ten metres are gone.
	at(4);
	at(6);
	expect(spare.due(0)).toBe(true);
});
