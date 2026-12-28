// The Oktoberfest as one sees it from a kilometre away: the roofs of its tents in two rows, the big
// wheel, and at night their lamps. It stands for good in autumn, until the fair itself is there.
import { Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { type FieldHeight, stand } from '../../wiesn/layout';
import { toFieldFrom } from '../../wiesn/ride/all';
import { AXLE } from '../../wiesn/rides/wheel';
import { GATE, RIDES, SETBACK, TENTS, WHEEL } from '../../wiesn/site';
import { Sheet, type V3 } from './sheet';

const [WHITE, RED, LAMP] = [0xe9e8e4, 0xb8322a, 0xffb450];
const spot = new Vector3();

function tents(sheet: Sheet, height: FieldHeight): void {
	for (const t of TENTS) {
		const front = t.side * SETBACK;
		const into = stand(front, height(front, t.b), t.b, t.side > 0 ? Math.PI : 0);
		const p = (x: number, y: number, z: number): V3 =>
			spot.set(x, y, z).applyMatrix4(into).toArray() as unknown as V3;
		const [w, d, e, r] = [t.wide / 2, t.deep, t.eaves, t.ridge];
		for (const side of [-1, 1]) {
			sheet.quad(t.cloth[0], p(side * w, e, 0), p(side * w, e, -d), p(0, r, -d), p(0, r, 0));
			sheet.quad(
				t.wall,
				p(side * w, 0, 0),
				p(side * w, 0, -d),
				p(side * w, e, -d),
				p(side * w, e, 0)
			);
		}
		for (const z of [0, -d]) {
			sheet.quad(t.wall, p(-w, 0, z), p(w, 0, z), p(w, e, z), p(-w, e, z));
			sheet.quad(t.wall, p(-w, e, z), p(w, e, z), p(0, r, z), p(0, r, z));
		}
	}
}

/** Its rim, every second spoke, the legs and the cabins; `lit` only what has lamps on it. */
function wheel(sheet: Sheet, height: FieldHeight, lit: boolean): void {
	const into = toFieldFrom('wheel', height);
	const p = (x: number, y: number, z: number): V3 =>
		spot.set(x, y, z).applyMatrix4(into).toArray() as unknown as V3;
	const { r, cabins } = WHEEL;
	const on = (i: number, by: number): V3 => {
		const a = (i / cabins) * Math.PI * 2;
		return p(Math.cos(a) * by, AXLE + Math.sin(a) * by, 0);
	};
	const [steel, wide] = lit ? [LAMP, 0.5] : [WHITE, 0.45];
	for (let i = 0; i < cabins; i++) {
		sheet.bar(steel, on(i, r), on(i + 1, r), wide);
		if (!(i % 4)) sheet.bar(steel, on(i, 1), on(i, r), wide * 0.6);
		if (!lit) sheet.bar(i % 2 ? RED : WHITE, on(i + 0.3, r - 1.2), on(i + 0.3, r + 1.2), 2.2);
	}
	for (const x of [-1, 1])
		for (const z of [-1, 1])
			sheet.bar(steel, p(x * 10.5, 0, z * 6.2), p(x * 0.5, AXLE, z * 2.9), lit ? 0.4 : 0.9);
}

/** The towers of the show street, and the gate. */
function towers(sheet: Sheet, height: FieldHeight): void {
	for (const [name, tall, wide] of [
		['drop', 38, 2.4],
		['chains', 20, 3],
		['slide', 16, 5]
	] as const) {
		const { a, b } = RIDES.find((it) => it.name === name)!;
		const y = height(a, b);
		sheet.bar(name === 'slide' ? RED : WHITE, [a, y, b], [a, y + tall, b], wide);
	}
	const y = height(0, GATE.b) + GATE.tall;
	sheet.quad(
		0x2f6fa8,
		[-GATE.wide / 2, y - 4, GATE.b],
		[GATE.wide / 2, y - 4, GATE.b],
		[GATE.wide / 2, y, GATE.b],
		[-GATE.wide / 2, y, GATE.b]
	);
}

/** All of it by day, and its lamps, both in the field's own metres. */
export function farFair(height: FieldHeight): { day: Sheet; lamps: Mesh } {
	const [day, night] = [new Sheet(), new Sheet()];
	tents(day, height);
	wheel(day, height, false);
	towers(day, height);
	wheel(night, height, true);
	const lamps = new Mesh(night.geometry(), new MeshBasicMaterial({ color: LAMP, side: 2 }));
	lamps.name = 'lamps of the wheel from afar';
	return { day, lamps };
}
