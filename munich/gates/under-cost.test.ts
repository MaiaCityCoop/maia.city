// What the stations may cost: nothing for whoever walks above them, and down there no more than a
// phone can draw.
import { describe, expect, test } from 'bun:test';
import { Group, Mesh, Vector3 } from 'three';
import type { Arrays } from '../city/pack';
import { Hall } from '../engine/rooms/hall';
import { dark, darkUniforms } from '../engine/under/dark';
import { readWays, type UnderMeta } from '../engine/under/data';
import { Floors } from '../engine/under/floors';
import { FEWER } from '../engine/under/folk';
import { aboard, MOST } from '../engine/under/folk/riders';
import { spot } from '../engine/under/line';
import { Soon } from '../engine/under/soon';
import { roomFor } from '../engine/under/stations';
import { Trains } from '../engine/under/trains';
import { buildCarriage } from '../engine/under/trains/body';
import { Fleet } from '../engine/under/trains/fleet';
import { MAKES } from '../engine/under/trains/makes';
import { ROWS } from '../engine/under/trains/sheet';
import { Tunnels } from '../engine/under/tunnels';
import { asset } from './read';

const ways = readWays(asset('under') as unknown as { meta: UnderMeta; arrays: Arrays });
const corners = (mesh: Mesh) =>
	mesh.geometry.index?.count ?? mesh.geometry.attributes.position!.count;

describe('the stations cost', () => {
	test('nothing above the ground: no train is even put together', () => {
		const u = darkUniforms();
		const fleet = new Fleet(ways, u, new Tunnels(ways, dark(u)).stretches);
		const trains = new Trains(ways);
		trains.to(500, 17);
		fleet.show(trains, new Vector3(0, 1.6, 0), false);
		expect(fleet.object.children.length).toBe(0);
		expect(fleet.object.visible).toBe(false);
		// Whoever comes near a stair has them made one after the other, not all in one frame.
		fleet.prepare();
		expect(fleet.object.children.length).toBe(2);
	});

	test('no frame to wait for: a floor shows when it is compiled, or when that takes too long', async () => {
		let now = 0;
		const soon = new Soon(() => now);
		const [fast, slow] = [new Group(), new Group()];
		expect(soon.warm(fast)).toBe(true);
		const asked: Group[] = [];
		soon.ahead = (group) => {
			asked.push(group);
			return group === fast ? Promise.resolve() : new Promise(() => {});
		};
		expect([soon.warm(fast), soon.warm(slow)]).toEqual([false, false]);
		await Promise.resolve();
		expect([soon.warm(fast), soon.warm(slow)]).toEqual([true, false]);
		now = 2000;
		expect(soon.warm(slow)).toBe(true);
		expect(asked).toEqual([fast, slow]);
	});

	test('one station is made ready in the tunnel, the one ahead', () => {
		const floors = new Floors(ways);
		const railAt = (place: string) => {
			const { rails } = ways.halls.find((h) => h.place === place)!;
			return rails.find((r) => r.track === 'u36-north')!;
		};
		const [from, to] = [railAt('marienplatz-u'), railAt('odeonsplatz-u36')];
		const { line } = ways.tracks.find((t) => t.name === 'u36-north')!;
		const at = (s: number) => {
			const { x, y, z } = line.read(s, spot());
			return [x, y + 2, z] as const;
		};
		// Just out of one station nothing is made; before the next one its platform is.
		expect(floors.coming(...at(from.to + 20), 260, 'marienplatz')).toBe(-1);
		const next = floors.coming(...at(to.from - 100), 260, 'marienplatz');
		expect(ways.floors[next]?.folder).toBe('odeonsplatz');
	});

	test('at most 60,000 triangles and 40 calls for a floor of Marienplatz', () => {
		for (const floor of ways.floors.filter((f) => f.folder === 'marienplatz')) {
			const hall = new Hall(roomFor(floor, ways), () => 0);
			hall.build();
			const meshes = hall.object.children.filter((m): m is Mesh => m instanceof Mesh);
			expect(meshes.length, floor.name).toBeLessThan(40);
			const all = meshes.reduce((sum, m) => sum + corners(m) / 3, 0);
			expect(all, floor.name).toBeLessThan(60_000);
		}
	});

	test('at most 14,000 triangles for a carriage, and people in four of them', () => {
		for (const make of Object.values(MAKES)) {
			const { body, panes } = buildCarriage(make);
			expect((body.index!.count + panes.index!.count) / 3).toBeLessThan(14_000);
		}
		expect(MOST).toBeLessThan(5);
		// Bodies cost the most down there, so a weak card gets far fewer.
		expect(FEWER.low.share * FEWER.low.cars).toBeLessThan((FEWER.high.share * FEWER.high.cars) / 8);
		expect(aboard('u-middle', 0).length).toBeLessThan(60);
	});

	test('every line and end has its row on the picture of signs', () => {
		expect(ways.times.goals.length).toBeGreaterThan(40);
		expect(ways.times.goals.length).toBeLessThanOrEqual(ROWS);
	});
});
