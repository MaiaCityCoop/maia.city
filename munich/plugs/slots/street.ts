// Street furniture standing alone, drawn by the people's own table of things.
import { Box3, type IUniform, type Mesh, Vector3 } from 'three';
import type { Frame } from '../../engine/part';
import { CATALOG, type Thing, type ThingKind } from '../../engine/people/catalog';
import type { Floor } from '../../engine/people/floor';
import { halos } from '../../engine/people/lamplight';
import { Library } from '../../engine/people/library';
import { Things } from '../../engine/people/things';
import type { Shown } from '../families';
import { alone, free } from './alone';

/** No kerb and no wall around: the floor of the city says nothing here. */
const LEVEL = { lift: () => 0 } as unknown as Floor;

/** The room a model takes, for a camera that has to frame it: its corners live in a table. */
function roomOf(kind: ThingKind): Box3 {
	const box = new Box3();
	for (const { p } of CATALOG[kind].make(true).corners) box.expandByPoint(new Vector3(...p));
	return box;
}

/** `heading` counts from -z, where the models look; PI turns them towards whoever looks from +z. */
export function put(things: readonly Thing[]): Shown {
	const library = new Library();
	const uniforms: Record<string, IUniform> = { uLibrary: { value: null } };
	const all = new Things([...things], library, LEVEL, () => 0, uniforms);
	const table = library.texture();
	uniforms.uLibrary!.value = table;
	const box = new Box3();
	for (const { kind, x, y, z, heading, long } of things) {
		const own = roomOf(kind);
		own.min.x *= long;
		own.max.x *= long;
		// Turned about its foot: the four corners of its floor span the new room.
		const [c, s] = [Math.cos(heading), Math.sin(heading)];
		for (const u of [own.min.x, own.max.x])
			for (const v of [own.min.z, own.max.z])
				for (const h of [own.min.y, own.max.y])
					box.expandByPoint(new Vector3(x + c * u - s * v, y + h, z + s * u + c * v));
	}
	for (const mesh of [all.drawn, all.shadows]) mesh.geometry.boundingBox = box;
	const shine: Mesh = halos(all);
	const lit = (shine.geometry as unknown as { instanceCount: number }).instanceCount > 0;
	return alone(
		lit ? [all.object, shine] : [all.object],
		{
			update(frame: Frame) {
				all.update(frame);
				shine.visible = lit && frame.air.night > 0.02;
			},
			dispose() {
				all.dispose();
				table.dispose();
				free([shine]);
			}
		},
		[...all.rows.slice(0, things.length * 12)]
	);
}
