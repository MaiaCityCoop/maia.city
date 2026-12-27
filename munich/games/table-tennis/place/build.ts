// Draws the place: tables, benches and what lies on them in one call with the drawing of the games'
// own things (modules/draw), the bare ground in a second one, and in autumn the leaves in a third.
import { Group } from 'three';
import type { Frame } from '../../../engine/part';
import type { Kit } from '../../../engine/parts';
import { shapeData } from '../../../modules/draw/build';
import { PAINT } from '../../../modules/draw/paint';
import { Things } from '../../../modules/draw/things';
import { opens } from '../../../modules/play';
import { floorOf } from '../../../modules/play/place';
import type { Manifest } from '../../../modules/door/contract';
import manifest from '../manifest.json';
import { bareGround, leaves } from './ground';
import { ball, bench, cushion, cushioned, rowOf, table } from './pieces';
import { BENCHES, PLACE, planeOf, TABLE, TABLES } from './plan';

/** Metres at which it is drawn; behind the trees nobody misses it. */
const SEEN = 150;
const AWAY = -60;
const nobody = () => false;
const WHERE = { table: 0, bench: 5, snow: 7, ball: 12, seats: 13 } as const;

export class Tables {
	readonly object = new Group();
	private readonly things = new Things(PAINT);
	private readonly ground;
	private readonly fallen;
	private readonly plane;
	private lies = { snow: -1, ball: false };

	constructor({ height }: Pick<Kit, 'height'>) {
		const zero = floorOf(PLACE, height);
		this.plane = planeOf(height);
		this.object.position.set(PLACE.at[0], zero, PLACE.at[1]);
		this.object.rotation.y = -PLACE.turn;
		[table(), bench(), cushion(), ball(), cushioned()].forEach((bits, id) =>
			this.things.shape({ id, data: shapeData(rowOf(bits)) })
		);
		TABLES.forEach((z, i) => this.stands(WHERE.table + i, 0, 0, this.plane(0, z), z));
		BENCHES.forEach(({ x, z }, i) => this.stands(WHERE.bench + i, 1, x, this.plane(x, z), z));
		TABLES.forEach((z, i) => this.stands(WHERE.snow + i, 2, 0, AWAY, z));
		this.stands(WHERE.ball, 3, 0, AWAY, 0);
		BENCHES.forEach(({ x, z }, i) => this.stands(WHERE.seats + i, 4, x, AWAY, z));
		this.ground = bareGround(height, zero);
		this.fallen = leaves(height);
		this.object.add(this.things.object, this.ground, this.fallen);
		this.object.updateMatrixWorld(true);
		this.settle();
	}

	private stands(id: number, shape: number, x: number, y: number, z: number): void {
		this.things.add(Float64Array.of(id, shape, -1));
		this.things.move(Float64Array.of(id, x, y, z, 0, 0, 0, 1));
	}
	private settle(): void {
		this.things.stepped();
		this.things.draw(1, nobody);
	}

	/** Things and leaves that are drawn. */
	get triangles(): number {
		const own = this.fallen.geometry.getAttribute('position').count / 3;
		return this.things.triangles + own + this.ground.geometry.getIndex()!.count / 3;
	}

	update({ air }: Pick<Frame, 'air'>, far: number): void {
		this.object.visible = far < SEEN;
		if (!this.object.visible) return;
		this.fallen.visible = air.season === 'autumn' && air.snow < 0.3;
		// Snow grows in steps one does not see; the ball that somebody forgot lies on it.
		const snow = Math.round(Math.min(Math.max(air.snow - 0.12, 0) / 0.5, 1) * 20) / 20;
		const lost = !opens(manifest as unknown as Manifest, air);
		if (snow === this.lies.snow && lost === this.lies.ball) return;
		this.lies = { snow, ball: lost };
		const lays = (id: number, x: number, z: number) => {
			const y = snow ? this.plane(x, z) - 0.075 * (1 - snow) : AWAY;
			this.things.move(Float64Array.of(id, x, y, z, 0, 0, 0, 1));
		};
		TABLES.forEach((z, i) => lays(WHERE.snow + i, 0, z));
		BENCHES.forEach(({ x, z }, i) => lays(WHERE.seats + i, x, z));
		const y = this.plane(0, 0) + TABLE.high + 0.02 + 0.055 * snow;
		this.things.move(Float64Array.of(WHERE.ball, 0.14, lost ? y : AWAY, 0.36, 0, 0, 0, 1));
		this.settle();
	}

	dispose(): void {
		this.things.dispose();
		for (const { geometry, material } of [this.ground, this.fallen]) {
			geometry.dispose();
			(material as { dispose(): void }).dispose();
		}
	}
}
