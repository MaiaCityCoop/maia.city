// What stands on the Hackerbrücke, on the platform and between the tracks, for whoever walks: cut
// out of the very shapes the place is drawn with. The railing and the piers have plainer
// bodies of their own in seam.ts.
import type { BufferGeometry } from 'three';
import type { HeightAt } from '../../city/height';
import { box } from '../body';
import type { Mould } from '../mould';
import type { Baked } from '../parts';
import { arches } from './bridge/arch';
import { lamps } from './bridge/railing';
import { beside } from './field/beside';
import { Net } from './field/net';
import { MAST, overhead } from './field/overhead';
import { signals } from './field/signals';
import { lay, linesOf } from './field/tracks';
import { FOOT } from './field/wires';
import { Form } from './kit/form';
import { at, frame, MIDDLE, TURN } from './plan';
import { Platform } from './platform/build';
import { ENDS, PLATFORM } from './platform/plan';
import { bareOfHacker } from './seam';
import { shell } from './station/shell';

const formed = (make: (f: Form) => void): BufferGeometry => {
	const form = new Form();
	make(form);
	return form.build();
};

/** `drawn` hands over what is built already, by the names of index.ts. */
export function hackerMoulds(
	height: HeightAt,
	streets: Baked['streets'],
	drawn: (name: string) => BufferGeometry | undefined = () => undefined
): Mould[] {
	const land = bareOfHacker(height);
	const tracks = () => {
		const all = lay(linesOf(streets), land);
		return [all, new Net(all)] as const;
	};
	/** One stands on the platform where it is, and on the ballast beside it. */
	const below: HeightAt = (x, z) => {
		const y = land(x, z);
		return PLATFORM.floor(...frame(x, z), y) ?? y;
	};
	const middle = at(126, (ENDS.from + ENDS.to) / 2);
	const wide = (ENDS.to - ENDS.from) / 2 + 15;
	const own = (name: string, make: (f: Form) => void) => () => drawn(name) ?? formed(make);
	return [
		{
			...{ name: 'platform', at: middle, reach: wide, land: below },
			shape: own('platform', (f) => new Platform(land).build(f))
		},
		{
			...{ name: 'bus station', at: at(173, 114), reach: 100, land },
			shape: own('bus station', (f) => shell(f, land, true))
		},
		// The hangers come down through the pavement, and the feet of the arches with them.
		{ name: 'bridge', at: MIDDLE, reach: 90, shape: own('bridge', (f) => arches(f, true)) },
		{ name: 'lamp', at: MIDDLE, reach: 130, shape: () => formed((f) => lamps(f)) },
		{
			...{ name: 'signals', at: MIDDLE, reach: 320, land },
			shape: own('signals', (f) => signals(f, ...tracks(), land))
		},
		{
			...{ name: 'mast', at: MIDDLE, reach: 640 },
			// On its foot of concrete stand four angles with flat bars between them.
			bodies: () =>
				overhead(tracks()[0], land).masts.map(({ x, y, z }) =>
					box('mast', [x, y, z], [FOOT, FOOT, MAST], TURN)
				)
		},
		{
			...{ name: 'beside the tracks', at: MIDDLE, reach: 320, land },
			shape: own('beside the tracks', (f) => beside(f, ...tracks(), land))
		}
	];
}
