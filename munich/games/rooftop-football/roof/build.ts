// Draws the sports ground: its floors, and everything that stands on them in one call, with the
// drawing of the games' own things (modules/draw), so that steel, nets and cloth look the same in
// both.
import { Group, type Mesh } from 'three';
import type { Frame } from '../../../engine/part';
import type { Kit } from '../../../engine/parts';
import { shapeData } from '../../../modules/draw/build';
import { PAINT } from '../../../modules/draw/paint';
import { Things } from '../../../modules/draw/things';
import { pitch, terrace } from './ground';
import { lights } from './lights';
import { bits, lenses, rowOf } from './pieces';
import { levels, PLACE } from './plan';

/** Metres at which posts and nets are drawn, and at which the lamps light anything one sees. */
const [SEEN, LIT] = [420, 170];
const nobody = () => false;

export class Roof {
	readonly object = new Group();
	private readonly things = new Things(PAINT);
	private readonly floors: readonly Mesh[] = [pitch(), terrace()];
	private readonly lamps;
	private near = false;
	private glows: boolean | null = null;

	constructor(kit: Pick<Kit, 'height' | 'pass'>) {
		const { base, yard } = levels(kit.height);
		const own = new Group();
		own.position.set(PLACE.at[0], base, PLACE.at[1]);
		own.rotation.y = -PLACE.turn;
		[bits(base - yard), lenses()].forEach((list, id) => {
			this.things.shape({ id, data: shapeData(rowOf(list)) });
			this.things.add(Float64Array.of(id, id, -1));
			this.things.move(Float64Array.of(id, 0, 0, 0, 0, 0, 0, 1));
		});
		for (const floor of this.floors) floor.receiveShadow = true;
		own.add(this.things.object, ...this.floors);
		this.lamps = lights(kit, () => this.near);
		this.object.add(own, this.lamps.shine);
		this.object.updateMatrixWorld(true);
	}

	get triangles(): number {
		return this.things.triangles;
	}

	update({ air }: Pick<Frame, 'air'>, far: number): void {
		const glows = air.night > 0.12;
		this.near = far < LIT;
		this.things.object.visible = far < SEEN;
		this.lamps.shine.visible = glows && far < SEEN;
		if (glows && this.near) this.lamps.light();
		if (glows === this.glows) return;
		this.glows = glows;
		// By day the panes of the lamps are only glass.
		this.things.move(Float64Array.of(1, 0, glows ? 0 : -40, 0, 0, 0, 0, glows ? 1 : 0.001));
		this.things.stepped();
		this.things.draw(1, nobody);
	}

	dispose(): void {
		this.lamps.dispose();
		this.things.dispose();
		for (const { geometry, material } of this.floors) {
			geometry.dispose();
			(material as { dispose(): void }).dispose();
		}
	}
}
