// Every solid body of the city, seen from all sides: no holes, nothing inside out, no broken number.
import { test } from 'bun:test';
import { backs, bridges, broken, models, plainBodies } from './bodies';
import { type Fault, hold } from './faults';
import { roofs } from './roofs';

const long = (list: readonly Fault[]) => list.filter((f) => f.much > 1);

test('no number is broken, and no triangle without area is longer than a metre', () => {
	const { none, slivers } = broken([...models(), ...bridges()]);
	const plain = broken(plainBodies());
	hold('broken numbers', [...none, ...plain.none], 'numbers');
	hold('slivers in models', long(slivers));
	hold('slivers in roofs', long(roofs().slivers));
});

test('from no side does one look into a body from behind', () => {
	const [own, plain] = [models(), plainBodies()];
	const seen = [0, 90, 180, 270].map((turn) =>
		backs([...own, ...plain], { turn, tilt: turn % 180 ? 30 : 45, step: 0.8 })
	);
	const worst = new Map<string, Fault>();
	for (const fault of seen.flat()) {
		const key = `${Math.floor(fault.x / 12)},${Math.floor(fault.z / 12)}`;
		if ((worst.get(key)?.much ?? 0) < fault.much) worst.set(key, fault);
	}
	const all = [...worst.values()].filter((f) => f.much > 2);
	hold(
		'holes in models',
		all.filter((f) => !f.what.includes('houses')),
		''
	);
	hold(
		'holes in plain houses',
		all.filter((f) => f.what.includes('houses')),
		''
	);
});
