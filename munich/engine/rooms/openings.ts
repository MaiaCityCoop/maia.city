// The outlines of windows and doors as flat pieces: the panes one sees, the light an open door
// shows from afar, and the hole that lets one look into a room from the street.
import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from 'three';
import type { Door, Head, Room, V2, V3, Window } from './contract';
import { HEADS, PANE } from './uniforms';

/** Corners of an opening, from the middle of its foot, counter-clockwise as seen from outside. */
export function edge({ w, h, head }: { w: number; h: number; head: Head }, parts = 10): V2[] {
	const half = w / 2;
	if (head === 'flat')
		return [
			[-half, 0],
			[half, 0],
			[half, h],
			[-half, h]
		];
	const right: V2[] = [];
	const spring = head === 'round' ? h - half : h - w * 0.866;
	for (let i = 0; i <= parts; i++) {
		const a = (i / parts) * (head === 'round' ? Math.PI / 2 : Math.PI / 3);
		if (head === 'round') right.push([Math.cos(a) * half, spring + Math.sin(a) * half]);
		else right.push([Math.cos(a) * w - half, spring + Math.sin(a) * w]);
	}
	const left = right.slice(0, -1).reverse();
	return [[-half, 0], [half, 0], ...right, ...left.map(([x, y]): V2 => [-x, y])];
}

type Hole = Window | Door;
const tintOf = (o: Hole): V3 => ('tint' in o ? o.tint : [1, 1, 1]);

/** Flat pieces for some openings in one mesh, moved outwards by `out` metres; they face inwards. */
export function sheets(openings: readonly Hole[], out = 0): BufferGeometry {
	const pos: number[] = [];
	const pane: number[] = [];
	const size: number[] = [];
	const kind: number[] = [];
	const tint: number[] = [];
	const facing: number[] = [];
	const index: number[] = [];
	openings.forEach((o, id) => {
		const first = pos.length / 3;
		const ring = edge(o);
		const glass =
			'tint' in o ? [PANE[o.glass ?? 'clear'], id, o.lights ?? 1, o.veil ?? 0.1] : [-1, id, 1, 0];
		for (const [x, y] of ring) {
			pos.push(
				o.at[0] + o.out[1] * x + o.out[0] * out,
				o.at[1] + y,
				o.at[2] - o.out[0] * x + o.out[1] * out
			);
			pane.push(x, y);
			size.push(o.w, o.h, HEADS[o.head], 0);
			kind.push(...glass);
			tint.push(...tintOf(o));
			facing.push(o.out[0], 0, o.out[1]);
		}
		for (const [a, b, c] of ShapeUtils.triangulateShape(
			ring.map((p) => new Vector2(...p)),
			[]
		))
			index.push(first + a!, first + c!, first + b!);
	});
	const g = new BufferGeometry();
	const set = (name: string, list: number[], n: number) =>
		g.setAttribute(name, new BufferAttribute(new Float32Array(list), n));
	set('position', pos, 3);
	set('aPane', pane, 2);
	set('aSize', size, 4);
	set('aKind', kind, 4);
	set('aTint', tint, 3);
	set('aOut', facing, 3);
	g.setIndex(index);
	return g;
}

export const glassSheets = (room: Room) => sheets(room.windows);
