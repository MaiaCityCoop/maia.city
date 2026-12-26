// Shadows are correct only if the sun is. Checked against the sky itself: the noon heights that
// follow from Munich's latitude, and published sunrise and sunset times.
import { expect, test } from 'bun:test';
import { sunAt } from '../engine/sun';

const LAT = 48.1374;
const highest = (day: number) => {
	let best = sunAt(day, 0);
	for (let h = 9; h < 15; h += 1 / 60) {
		const s = sunAt(day, h);
		if (s.altitude > best.altitude) best = s;
	}
	return best;
};
/** The hour the sun's upper edge crosses the horizon, refraction included. */
const crossing = (day: number, from: number, to: number) => {
	let lo = from;
	let hi = to;
	const up = sunAt(day, hi).altitude > -0.833;
	for (let i = 0; i < 40; i++) {
		const mid = (lo + hi) / 2;
		if (sunAt(day, mid).altitude > -0.833 === up) hi = mid;
		else lo = mid;
	}
	return (lo + hi) / 2;
};

test('the sun is as high at noon as the solstices demand, due south', () => {
	const summer = highest(172);
	const winter = highest(355);
	expect(Math.abs(summer.altitude - (90 - LAT + 23.44))).toBeLessThan(0.1);
	expect(Math.abs(winter.altitude - (90 - LAT - 23.44))).toBeLessThan(0.1);
	expect(Math.abs(summer.azimuth - 180)).toBeLessThan(0.6);
	expect(Math.abs(winter.azimuth - 180)).toBeLessThan(0.6);
});

test('it rises and sets in Munich when it really does, within four minutes', () => {
	const near = (hour: number, h: number, m: number) =>
		expect(Math.abs(hour - (h + m / 60)) * 60).toBeLessThan(4);
	near(crossing(172, 3, 8), 5, 14);
	near(crossing(172, 18, 23), 21, 17);
	near(crossing(355, 5, 11), 8, 1);
	near(crossing(355, 13, 19), 16, 22);
});

test('it stands in the east in the morning and in the west in the evening', () => {
	expect(sunAt(80, 7).dir[0]).toBeGreaterThan(0.5);
	expect(sunAt(80, 17.5).dir[0]).toBeLessThan(-0.5);
	expect(sunAt(80, 12).dir[2]).toBeGreaterThan(0.3);
});
