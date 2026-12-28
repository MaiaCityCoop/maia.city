// Who looks for ways into the yards reads the houses as they are baked, landmarks with their gates.
import { expect, test } from 'bun:test';
import { Town } from '../../bake/ways/town';
import { baked } from './town';

test('the bake finds every house, and the gates of the landmarks open in it', () => {
	const { buildings, streets } = baked();
	const town = new Town({
		...{ buildings: buildings.arrays, wells: [], height: () => 0 },
		streets: streets as ConstructorParameters<typeof Town>[0]['streets']
	});
	expect(town.bodies.length).toBeGreaterThan(20_000);
	expect(town.bodies.filter((b) => b.open).length).toBeGreaterThan(8);
	expect(town.bodies.filter((b) => b.open && !((b.open[0]?.length ?? 0) > 2))).toEqual([]);
});
