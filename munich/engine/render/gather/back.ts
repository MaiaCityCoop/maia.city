// The way back: where on the last picture lay what a pixel shows now? For all that stands still the
// camera's own movement says so, together with how far away it is; whoever walks or drives by has a
// way of their own (movers.ts).
import { Matrix3, Matrix4, type PerspectiveCamera, Vector2, Vector3 } from 'three';

/** Farther than this in one frame is no movement but another place, in metres; and so is a turn of
 * more than this, as a cosine. A tablet that manages ten frames a second still turns less. */
const LEAP = 6;
const SPUN = Math.cos(0.6);
/** Below this the camera stands still: thousandths of a pixel. */
const STILL = 1e-6;

type Lens = { x: number; y: number; ox: number; oy: number };

export class Back {
	/** From a pixel's place in the picture (-1 to 1, and 1) to that in the last one, for what is
	 * endlessly far: the camera's turn alone. */
	readonly turn = new Matrix3();
	/** What the camera's own step adds to it, for each unit of one over the metres. */
	readonly step = new Vector3();
	/** One over the metres from the camera is `x + y * depth`. */
	readonly deep = new Vector2();
	/** The camera has not moved since the last picture. */
	still = false;
	/** There is no way back: another place, or the first picture. */
	lost = true;
	private readonly was = new Matrix4();
	private readonly now = new Matrix4();
	private lens: Lens = { x: 1, y: 1, ox: 0, oy: 0 };
	private old: Lens = this.lens;
	/** The camera's directions now, and how far it has gone; for whoever moves: as they see it. */
	private readonly axes = new Float64Array(9);
	private readonly gone = new Float64Array(3);
	private first = true;

	/** To be told of the camera once for every picture, without its nudge. */
	look(camera: PerspectiveCamera): void {
		const { near, far, projectionMatrix, matrixWorld } = camera;
		const p = projectionMatrix.elements;
		const lens = { x: p[0]!, y: p[5]!, ox: p[8]!, oy: p[9]! };
		this.deep.set(1 / near, 1 / far - 1 / near);
		this.was.copy(this.first ? matrixWorld : this.now);
		this.old = this.first ? lens : this.lens;
		this.now.copy(matrixWorld);
		this.lens = lens;
		const [n, w] = [this.now.elements, this.was.elements];
		for (let j = 0; j < 9; j++) this.axes[j] = n[j + Math.floor(j / 3)]!;
		for (let i = 0; i < 3; i++) this.gone[i] = n[12 + i]! - w[12 + i]!;
		const facing = n[8]! * w[8]! + n[9]! * w[9]! + n[10]! * w[10]!;
		this.lost = this.first || Math.hypot(...this.gone) > LEAP || facing < SPUN;
		this.first = false;
		this.aim(this.turn, this.step);
		this.still = !this.lost && this.rests();
	}

	/** The way back for something that moved by itself: how it stood then and how it stands now, each
	 * as three directions and a place. For it the camera has moved as well, the other way round. */
	of(then: ArrayLike<number>, now: ArrayLike<number>, turn: Matrix3, step: Vector3): void {
		const n = this.now.elements;
		/** A direction as it is now, turned back with the thing. */
		const turned = (x: number, y: number, z: number, i: number) => {
			let sum = 0;
			for (let k = 0; k < 3; k++)
				sum += then[3 * k + i]! * (now[3 * k]! * x + now[3 * k + 1]! * y + now[3 * k + 2]! * z);
			return sum;
		};
		const off = [n[12]! - now[9]!, n[13]! - now[10]!, n[14]! - now[11]!] as const;
		for (let i = 0; i < 3; i++) {
			for (let j = 0; j < 3; j++)
				this.axes[3 * j + i] = turned(n[4 * j]!, n[4 * j + 1]!, n[4 * j + 2]!, i);
			this.gone[i] = turned(...off, i) + then[9 + i]! - this.was.elements[12 + i]!;
		}
		this.aim(turn, step);
	}

	/** The next picture begins anew. */
	forget(): void {
		this.first = true;
	}

	/** In the camera's own directions, so that the numbers stay small and exact however far away from
	 * the middle of the map one stands, and a tower at the horizon does not tremble. */
	private aim(turn: Matrix3, step: Vector3): void {
		const { was, axes: n, gone, lens, old } = this;
		const w = was.elements;
		/** Direction `j` of the camera now, along direction `i` of the one before. */
		const along = (i: number, j: number) =>
			w[4 * i]! * n[3 * j]! + w[4 * i + 1]! * n[3 * j + 1]! + w[4 * i + 2]! * n[3 * j + 2]!;
		const t = turn.elements;
		// A pixel looks along ((x + ox) / lx, (y + oy) / ly, -1) in the camera's own directions.
		const from = (i: number, out: [number, number, number]) => {
			out[0] = along(i, 0) / lens.x;
			out[1] = along(i, 1) / lens.y;
			out[2] = (along(i, 0) * lens.ox) / lens.x + (along(i, 1) * lens.oy) / lens.y - along(i, 2);
			return out;
		};
		const [x, y, z] = [from(0, [0, 0, 0]), from(1, [0, 0, 0]), from(2, [0, 0, 0])];
		for (let k = 0; k < 3; k++) {
			t[3 * k] = x[k]! * old.x + z[k]! * old.ox;
			t[3 * k + 1] = y[k]! * old.y + z[k]! * old.oy;
			t[3 * k + 2] = -z[k]!;
		}
		const off = (i: number) =>
			gone[0]! * w[4 * i]! + gone[1]! * w[4 * i + 1]! + gone[2]! * w[4 * i + 2]!;
		const [sx, sy, sz] = [off(0), off(1), off(2)];
		step.set(sx * old.x + sz * old.ox, sy * old.y + sz * old.oy, -sz);
	}

	private rests(): boolean {
		const { turn, step, lens, old } = this;
		const e = turn.elements;
		const off = [e[0]! - 1, e[4]! - 1, e[8]! - 1, e[1]!, e[2]!, e[3]!, e[5]!, e[6]!, e[7]!];
		return (
			old.x === lens.x &&
			old.y === lens.y &&
			step.length() < STILL &&
			off.every((v) => Math.abs(v) < STILL)
		);
	}

	/** Where a place of this picture (-1 to 1) with this depth lay in the last one; as the shader has
	 * it (gather.glsl.ts). */
	from(x: number, y: number, depth: number, turn = this.turn, step = this.step): [number, number] {
		const near = this.deep.x + this.deep.y * depth;
		const e = turn.elements;
		const at = (i: number, by: number) => e[i]! * x + e[3 + i]! * y + e[6 + i]! + by * near;
		const w = at(2, step.z);
		return [at(0, step.x) / w, at(1, step.y) / w];
	}
}
