// The meadow keeps what the ground has answered. When a tile of ground comes, all grass that depends on
// it is asked about anew, over the tile's edge as well, in whatever order its neighbours came.
import { expect, test } from 'bun:test';
import { Material } from 'three';
import { awayFrom } from '../city/tile';
import { greenIn } from '../engine/meadow/wide';
import { Window } from '../engine/meadow/window';
import { WHOLE } from '../engine/stream/ground/data';
import { Lawns } from '../engine/stream/ground/lawns';
import { There } from '../engine/stream/ground/look';
import { GroundPart } from '../engine/stream/ground/part';
import { far, laid, whole } from './stream-ground/map';

/** The English Garden, the meadows by the Isar, the park at the Theresienwiese. */
const PLACES = [
	[1149, -1388],
	[100, 1111],
	[-1250, 420]
] as const;

test('grass on the border of two tiles is right, whichever of them came first', async () => {
	const { order, tiles } = far();
	const { land } = whole();
	for (const [x, z] of PLACES) {
		const near = tiles.filter((it) => it.id.length === WHOLE && awayFrom(it.box, x, z) < 300);
		expect(near.length).toBeGreaterThan(2);
		for (const list of [near, near.toReversed()]) {
			const lawns = new Lawns();
			const own = [greenIn(lawns.cover), lawns.lying(land), { side: 256, step: 2 }] as const;
			const window = new Window(...own);
			window.move(x, z, Infinity);
			const field = { add() {}, delete() {} };
			const known = { lawns, field, changed: (box: never) => window.again(box) };
			const ask = { build: async (id: string) => laid(id) };
			const part = new GroundPart(
				tiles,
				ask as never,
				new Material(),
				new There(order),
				known as never
			);
			for (const { id } of list) {
				part.shown(id, 'plain', part.dress('plain', await part.build(id)));
				window.move(x, z, Infinity);
			}
			const anew = new Window(...own);
			anew.move(x, z, Infinity);
			const wrong = (['look', 'kind', 'floor'] as const).map(
				(name) => window[name].filter((v, i) => v !== anew[name][i]).length
			);
			expect(wrong).toEqual([0, 0, 0]);
		}
	}
}, 120_000);
