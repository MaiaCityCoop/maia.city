// The stadium for somebody who sees it from the other end of the town: pitch, rows, backs, roofs and
// masts in one drawing of a few hundred triangles. It stands in for the real one until that is
// raised, so that the high bank is never bare; the map's own plain house of it is left out.
import {
	BufferAttribute,
	BufferGeometry,
	Color,
	DoubleSide,
	Mesh,
	MeshStandardMaterial
} from 'three';
import { at } from '../plan/edge';
import { PITCH } from '../plan/frame';
import { deepAt, length, rowsAt, type Stand, yOf } from '../plan/rows';
import { STANDS } from '../plan/stands';
import { COLOURS, MAST, MASTS, ROOFS } from '../plan/things';

type V3 = readonly [number, number, number];
const TURF = 0x5d7440;
const ROOF = 0xb3b7b6;
const CINDER = 0x8d8a83;

class Sheet {
	readonly at: number[] = [];
	readonly colour: number[] = [];
	private readonly now = new Color();

	quad(colour: number, a: V3, b: V3, c: V3, d: V3): void {
		this.now.set(colour);
		for (const p of [a, b, c, a, c, d]) {
			this.at.push(...p);
			this.colour.push(this.now.r, this.now.g, this.now.b);
		}
	}
}

/** Rows as one slope, the back of the stand down to the street, and its two sides. */
function stand(sheet: Sheet, s: Stand): void {
	const [from, to] = s.sides ?? [0, length(s)];
	const n = s.edge.pieces.length > 1 ? 16 : 1;
	const spot = (k: number, back: boolean, y: number | null): V3 => {
		const along = from + ((to - from) * k) / n;
		const deep = deepAt(s, along);
		const { x, z } = at(s.edge, along, back ? deep : s.gap);
		const top = yOf(s, rowsAt(s, along) - 1) + s.back.high;
		return [x, y ?? (back ? top : s.first), z];
	};
	const seat = s.kind === 'seat' ? COLOURS.seat : COLOURS.concrete;
	for (let k = 0; k < n; k++) {
		const [a, b] = [spot(k, false, null), spot(k + 1, false, null)];
		const [c, d] = [spot(k + 1, true, null), spot(k, true, null)];
		sheet.quad(seat, a, b, c, d);
		sheet.quad(COLOURS.concrete, d, c, spot(k + 1, true, 0), spot(k, true, 0));
	}
	for (const k of [0, n])
		sheet.quad(
			COLOURS.plaster,
			...([spot(k, false, 0), spot(k, true, 0), spot(k, true, null), spot(k, false, null)] as const)
		);
}

/** The whole of it, in the stadium's own metres. */
export function speck(): Mesh {
	const sheet = new Sheet();
	const { minX, maxX, minZ, maxZ } = PITCH.grass;
	const flat = (y: number, x: number, z: number, a: number, b: number) =>
		[
			[x, y, z],
			[a, y, z],
			[a, y, b],
			[x, y, b]
		] as const;
	sheet.quad(CINDER, ...flat(0.3, minX - 4, minZ - 4, maxX + 2, maxZ - 1));
	sheet.quad(TURF, ...flat(0.6, minX + 9, minZ + 2, maxX - 2, maxZ - 3));
	for (const s of STANDS) stand(sheet, s);
	for (const { stand: name, from, to, front, back, low } of ROOFS) {
		const { edge } = STANDS.find((s) => s.name === name)!;
		const p = (s: number, d: number, y: number): V3 => {
			const { x, z } = at(edge, s, d);
			return [x, y, z];
		};
		const [f, b] = [low.front + 0.6, low.back + 0.6];
		sheet.quad(ROOF, p(from, front, f), p(to, front, f), p(to, back, b), p(from, back, b));
	}
	for (const { x, z } of MASTS)
		for (const [dx, dz] of [
			[0.6, 0],
			[0, 0.6]
		] as const) {
			const foot = [
				[x - dx, 0, z - dz],
				[x + dx, 0, z + dz]
			] as const;
			sheet.quad(COLOURS.mast, foot[0], foot[1], up(foot[1]), up(foot[0]));
			// The wall of lamps on top is what one sees of a mast from far away.
			const [lx, lz] = [x - dx * 4, z - dz * 4];
			const [rx, rz] = [x + dx * 4, z + dz * 4];
			const { high } = MAST;
			const low = high - MAST.head.high;
			sheet.quad(COLOURS.mast, [lx, low, lz], [rx, low, rz], [rx, high, rz], [lx, high, lz]);
		}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(sheet.at), 3));
	g.setAttribute('color', new BufferAttribute(new Float32Array(sheet.colour), 3));
	g.computeVertexNormals();
	const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: DoubleSide });
	const mesh = new Mesh(g, m);
	mesh.name = 'stadium as a speck';
	mesh.castShadow = false;
	return mesh;
}
const up = ([x, , z]: V3): V3 => [x, MAST.high, z];
