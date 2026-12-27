// The points of the water: rows across the stream from wall to wall, dense where the wave stands
// and wider apart where the stream only runs. Heights come from the plan on the card.
import { Box3, BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import type { Quality } from '../../part';
import { eastAt, STRETCH, westAt, ZERO } from '../plan';

/** The water goes on into the dark under the bridge. */
export const UNDER = -659;
/** Metres between two rows at a place along the stream. */
const gapAt = (z: number): number => {
	const off = Math.max(z + 675, -695 - z, 0);
	return Math.min(0.105 + off * 0.02, 0.5);
};

/** Rows from the south to the north; `coarse` widens every gap by that much. */
export function rows(coarse = 1): number[] {
	const out = [UNDER];
	while (out.at(-1)! > STRETCH.north) out.push(out.at(-1)! - gapAt(out.at(-1)!) * coarse);
	out[out.length - 1] = STRETCH.north;
	return out;
}

/** Points across the stream and how far apart the rows lie, by the distance and by the card. */
const SHEETS = { near: [104, 1], plain: [52, 2], far: [16, 5] } as const;
/** From here on one coarse sheet is enough. */
const FAR = 150;
export const sheetFor = (away: number, quality: Quality): (typeof SHEETS)[keyof typeof SHEETS] =>
	away > FAR ? SHEETS.far : quality === 'low' ? SHEETS.plain : SHEETS.near;

export function sheet(across: number, coarse = 1): BufferGeometry {
	const lines = rows(coarse);
	const points = new Float32Array((across + 1) * lines.length * 3);
	const faces: number[] = [];
	lines.forEach((z, j) => {
		const [west, east] = [westAt(z), eastAt(z)];
		for (let i = 0; i <= across; i++) {
			const o = (j * (across + 1) + i) * 3;
			points[o] = west + ((east - west) * i) / across;
			points[o + 1] = ZERO;
			points[o + 2] = z;
			if (!j || i === across) continue;
			const [a, b] = [(j - 1) * (across + 1) + i, j * (across + 1) + i];
			faces.push(a, a + 1, b, b, a + 1, b + 1);
		}
	});
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(points, 3));
	g.setIndex(new BufferAttribute(new Uint32Array(faces), 1));
	const box = new Box3(
		new Vector3(903, ZERO - 1, STRETCH.north),
		new Vector3(920, ZERO + 2, UNDER)
	);
	g.boundingBox = box;
	g.boundingSphere = box.getBoundingSphere(new Sphere());
	return g;
}
