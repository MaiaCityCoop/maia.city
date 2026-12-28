// What stands on the Hackerbrücke, on the platform and between the tracks, for whoever walks: cut
// out of the very shapes the place is drawn with. The railing and the piers have plainer
// bodies of their own in seam.ts.
import type { BufferGeometry } from 'three';
import type { HeightAt } from '../../city/height';
import type { Ring } from '../../city/outlines';
import { type Body, box, isPost } from '../body';
import { bodiesInPieces, type Mould } from '../mould';
import type { Baked } from '../parts';
import { made } from '../render/queue';
import { arch, archesAt } from './bridge/arch';
import { lamps } from './bridge/railing';
import { beside } from './field/beside';
import { Net } from './field/net';
import { type Mast, MAST, overhead } from './field/overhead';
import { signals } from './field/signals';
import { lay, linesOf, type Track } from './field/tracks';
import { FOOT } from './field/wires';
import { Form } from './kit/form';
import { setDown } from './kit/many';
import { at, EDGE, frame, MIDDLE, SPAN, SPANS, TURN } from './plan';
import { Platform } from './platform/build';
import { ENDS, PLATFORM } from './platform/plan';
import { bareOfHacker } from './seam';
import { coatBodies, hallBodies } from './station/shell';

type Make = (f: Form) => void | Generator<void, void>;
const formed = (make: Make): BufferGeometry => {
	const form = new Form();
	const work = make(form);
	if (work) made(work);
	return form.build();
};

/** The tracks with their net and the masts beside them, for whoever has laid them already. */
export type Laid = { tracks: readonly Track[]; net: Net; masts: readonly Mast[] };

/** `drawn` hands over what is built already, by the names of index.ts. */
export function hackerMoulds(
	height: HeightAt,
	streets: Baked['streets'],
	drawn: (name: string) => BufferGeometry | undefined = () => undefined,
	laid?: Laid
): Mould[] {
	const land = bareOfHacker(height);
	const field = () => {
		const tracks = laid?.tracks ?? lay(linesOf(streets), land);
		return [tracks, laid?.net ?? new Net(tracks)] as const;
	};
	/** One stands on the platform where it is, and on the ballast beside it. */
	const below: HeightAt = (x, z) => {
		const y = land(x, z);
		return PLATFORM.floor(...frame(x, z), y) ?? y;
	};
	const middle = at(126, (ENDS.from + ENDS.to) / 2);
	const wide = (ENDS.to - ENDS.from) / 2 + 15;
	const own = (name: string, make: Make) => () => drawn(name) ?? formed(make);
	let one: BufferGeometry | undefined;
	return [
		{
			...{ name: 'platform', at: middle, reach: wide, land: below },
			shape: own('platform', (f) => new Platform(land).build(f))
		},
		...[hallBodies, coatBodies].map((make) => ({
			...{ name: 'bus station', at: at(173, 114), reach: 100, land },
			shape: () => formed((f) => make(f, land))
		})),
		// The hangers come down through the pavement, and the feet of the arches with them.
		...Array.from({ length: SPANS }, (_, i) => ({
			...{ name: 'bridge', at: at((i + 0.5) * SPAN, 0), reach: SPAN / 2 + EDGE },
			shape() {
				one ??= own('arches', (f) => arch(f, true))();
				return setDown(one, archesAt().slice(2 * i, 2 * i + 2));
			}
		})),
		{ name: 'lamp', at: MIDDLE, reach: 130, shape: () => formed((f) => lamps(f)) },
		{
			...{ name: 'signals', at: MIDDLE, reach: 320, land },
			shape: own('signals', (f) => signals(f, ...field(), land))
		},
		{
			...{ name: 'mast', at: MIDDLE, reach: 640 },
			// On its foot of concrete stand four angles with flat bars between them.
			bodies: () =>
				(laid?.masts ?? overhead(field()[0], land).masts).map(({ x, y, z }) =>
					box('mast', [x, y, z], [FOOT, FOOT, MAST], TURN)
				)
		},
		{
			...{ name: 'beside the tracks', at: MIDDLE, reach: 320, land },
			shape: own('beside the tracks', (f) => beside(f, ...field(), land))
		}
	];
}

const sides = (ring: Ring): number[] =>
	ring.flatMap((a, k) => [...a, ...ring[(k + 1) % ring.length]!]);

/** All bodies at once but one thing after the other, for whoever builds the place beside a running
 * picture: later the shapes they are cut from lie on the graphics card alone. */
export function* cutAll(list: readonly Mould[], land: HeightAt): Generator<void, Body[]> {
	const out: Body[] = [];
	for (const mould of list) {
		// An outline of corners never runs back on itself, so every side of it is a wall.
		for (const body of yield* bodiesInPieces(mould, land))
			if (isPost(body) || body.walls || body.rings.length > 1) out.push(body);
			else out.push({ ...body, walls: sides(body.rings[0]!) });
		yield;
	}
	return out;
}
