// A link that leads to a view: the same corner, the same hour, the same weather for everybody.
import { expect, test } from 'bun:test';
import { toLocal, WORLD } from '../city/geo';
import { readAddress, writeAddress } from '../ui/address';

const world = { hour: 17.5, season: 'autumn', weather: 'rain' } as const;
const [x, z] = toLocal(11.5811, 48.1521);
const view = { x, z, zoom: 0.312, yaw: -1.2, tilt: 0.07 };

test('whoever opens the link stands where the sender stood', () => {
	const there = readAddress(writeAddress(view, world))!;
	expect(Math.hypot(there.view.x - x, there.view.z - z)).toBeLessThan(0.15);
	expect(there.view.zoom).toBeCloseTo(view.zoom, 2);
	expect(Math.cos(there.view.yaw - view.yaw)).toBeGreaterThan(0.9999);
	expect(there.view.tilt).toBeCloseTo(view.tilt, 1);
	expect(there.world).toEqual({ ...world });
});

test('a person can read it: degrees of the map, compass, time of day', () => {
	expect(writeAddress(view, world)).toBe(
		'#at=48.15210,11.58110&zoom=0.312&look=291&up=4&time=17:30&season=autumn&weather=rain'
	);
});

test('half a link is enough, and the rest is a fine summer morning', () => {
	const there = readAddress('#at=48.1521,11.5811')!;
	expect(there.world).toEqual({ hour: 10, season: 'summer', weather: 'clear' });
	expect(there.view.zoom).toBe(0);
});

test('nonsense leads nowhere, and nobody lands outside the map', () => {
	for (const bad of ['', '#', '#top', '#at=a,b', '#at=48.1', '#zoom=1'])
		expect(readAddress(bad)).toBeNull();
	const far = readAddress('#at=52.5,13.4&zoom=9&time=99:99&season=monsoon&weather=lava&look=x')!;
	expect(far.view.x).toBe(WORLD.maxX);
	expect(far.view.z).toBe(WORLD.minZ);
	expect(far.view.zoom).toBe(1);
	expect(far.view.yaw).toBe(0);
	expect(far.world).toEqual({ hour: 10, season: 'summer', weather: 'clear' });
});
