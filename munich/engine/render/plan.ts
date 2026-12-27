// Decides which of the sun's four maps a frame has to draw: the nearest every time, the others when
// the view leaves them, the sun has moved on, or something in them may have walked. No graphics
// card in here, so a gate can count what a walk through the city costs.
import { type PerspectiveCamera, Vector3 } from 'three';
import {
	ball,
	Cascade,
	CASCADES,
	clearAir,
	horizon,
	lens,
	splits,
	type SunFrame,
	sunFrame
} from './cascades';

/** A map may be this much larger than its slice, so a moving view stays inside it for a while. */
const ROOM = [1.04, 1.1, 1.14, 1.16];
/** Frames after which a map is drawn again although nothing asks for it: cars and trees move. In
 * the widest one nothing moves that its pixels of a metre and more could show. */
const FRESH = [1, 2, 6, 600];
/** Metres over the ground from which cars and leaves are too small to be watched every frame. */
const HIGH = 300;
/** The sun may move on by half a degree before every map must follow at once. */
const FAR_OFF = Math.cos((0.5 * Math.PI) / 180);
const MOVED = Math.cos((0.02 * Math.PI) / 180);
const NOW = Number.POSITIVE_INFINITY;

export class Plan {
	/** How many maps are drawn, from the nearest on. */
	maps = CASCADES;
	readonly cascades = Array.from({ length: CASCADES }, () => new Cascade());
	/** The maps to draw now. */
	readonly due: number[] = [];
	readonly sun: SunFrame = { left: new Vector3(), up: new Vector3(), dir: new Vector3() };
	private readonly edges: number[] = [];
	private readonly at = Array.from({ length: CASCADES }, () => new Vector3());
	private readonly wide: number[] = Array(CASCADES).fill(0);
	private change = 0;

	/**
	 * Fills `due` and lays those maps anew. `dt` 0 is a cut: nothing of the last view is kept.
	 * `change` is another number whenever something has come, gone or changed its shape.
	 */
	update(
		camera: PerspectiveCamera,
		above: number,
		dt: number,
		sun: Vector3,
		tile: number,
		change = 0
	): void {
		if (change !== this.change) for (const c of this.cascades) c.stale = true;
		this.change = change;
		sunFrame(sun, this.sun);
		this.choose(camera, above, dt);
		const floor = camera.matrixWorld.elements[13]! - above - 12;
		for (const i of this.due) {
			const c = this.cascades[i]!;
			c.aim(this.sun, this.at[i]!, this.wide[i]!, tile, floor);
			c.age = 0;
			c.stale = false;
		}
	}

	forget(): void {
		for (const c of this.cascades) c.age = -1;
	}

	private choose(camera: PerspectiveCamera, above: number, dt: number): void {
		const e = camera.matrixWorld.elements;
		const [tanX, tanY] = lens(camera);
		splits(clearAir(above, e[9]!, 2 * Math.atan(tanY)), horizon(above), this.edges);
		this.due.length = 0;
		let best = -1;
		let most = 1;
		for (let i = 0; i < CASCADES; i++) {
			const c = this.cascades[i]!;
			if (i >= this.maps) {
				c.age = -1;
				continue;
			}
			const { ahead, radius } = ball(this.edges[i]!, this.edges[i + 1]!, tanX, tanY);
			this.at[i]!.set(e[12]! - e[8]! * ahead, e[13]! - e[9]! * ahead, e[14]! - e[10]! * ahead);
			this.wide[i] = radius * ROOM[i]!;
			const need = dt === 0 ? NOW : this.need(c, i, radius, above > HIGH ? 4 : 1);
			if (c.age >= 0) c.age++;
			if (need === NOW || (i === 0 && need >= 1)) this.due.push(i);
			else if (need >= most) [best, most] = [i, need];
		}
		// One of the larger maps in a frame at most, so their cost is spread out.
		if (best > 0) this.due.push(best);
	}

	/** 1 or more: draw it soon; without end: this very frame. */
	private need(c: Cascade, i: number, radius: number, calm: number): number {
		if (c.age < 0) return NOW;
		const turned = c.frame.dir.dot(this.sun.dir);
		if (turned < FAR_OFF) return NOW;
		const at = this.at[i]!;
		if (!c.covers(at.dot(c.frame.left), at.dot(c.frame.up), radius))
			return i === CASCADES - 1 ? NOW : 100;
		if (c.stale) return 90 - i;
		if (c.radius > this.wide[i]! * 1.15) return 50;
		const fresh = FRESH[i]! * calm;
		return (c.age + 1) / (turned < MOVED ? Math.min(fresh, 4) : fresh);
	}
}
