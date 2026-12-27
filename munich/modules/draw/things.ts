// All things of one game, however many shapes they have: one draw call, and one more for their
// shadows. Each is a row of numbers; between two steps of the game it glides from one place to the
// next, unless it was put somewhere else.
import { Group, Matrix4, type OrthographicCamera, Quaternion, Vector3 } from 'three';
import { ChunkMesh } from '../../engine/people/chunks';
import { Library, LIBRARY_WIDTH, type Piece, table } from '../../engine/people/library';
import { once } from '../../engine/render/once';
import { MOST } from '../door/contract';
import { turned } from '../door/measure';
import type { Done } from '../door/player';
import type { Paint } from './paint';
import { ROW } from './reel';
import { stuffOf } from './stuff';

/** Metres a thing may go in one step before it counts as put there and not moved. */
const LEAP = 3;
/** Metres a shadow map may be wide for things as small as these to be in it. */
const WIDE = 90;
const SIDE = 1024;

/** Who holds a thing, in which hand, and how it lies there; it glides too. */
export type Grip = { who: number; hand: 0 | 1; from: Spot; to: Spot };
type Thing = {
	id: number;
	row: number;
	piece: Piece;
	colour: number;
	from: Spot;
	to: Spot;
	/** Whether it has been anywhere yet, and in whose hand it is. */
	new: boolean;
	held: Grip | null;
};
export type Spot = { at: Vector3; way: Quaternion; size: number };
const spot = (): Spot => ({ at: new Vector3(), way: new Quaternion(), size: 1 });
function copy(a: Spot, b: Spot): void {
	b.at.copy(a.at);
	b.way.copy(a.way);
	b.size = a.size;
}

const [at, way, big, now, spin] = [
	...[new Vector3(), new Quaternion(), new Vector3(), new Matrix4(), new Matrix4()]
] as [Vector3, Quaternion, Vector3, Matrix4, Matrix4];

/** A turn as the door has it: clockwise from above, then up, then to the right. */
export function wayOf(yaw: number, pitch: number, roll: number, out: Quaternion): Quaternion {
	const m = turned(yaw, pitch, roll);
	spin.set(m[0]!, m[1]!, m[2]!, 0, m[3]!, m[4]!, m[5]!, 0, m[6]!, m[7]!, m[8]!, 0, 0, 0, 0, 1);
	return out.setFromRotationMatrix(spin);
}

export class Things {
	readonly object = new Group();
	private readonly library = new Library();
	private readonly shapes = new Map<number, Piece>();
	private readonly things = new Map<number, Thing>();
	private readonly free: number[] = [];
	private readonly data = new Float32Array(SIDE * Math.ceil((MOST.things * ROW) / SIDE) * 4);
	private readonly rows = table(this.data, SIDE, this.data.length / SIDE / 4);
	private readonly uniforms = {
		uThings: { value: this.rows },
		uLibrary: { value: null as unknown }
	};
	private readonly mesh: ChunkMesh;
	/** Whether the list of what is drawn, or the table of shapes, is not the one on the card. */
	private stale = true;
	private grown = true;

	constructor(paint: Paint) {
		const { material, shadow } = stuffOf(this.uniforms, paint);
		// Each thing twice at most would be too much; a thing is there once.
		const mesh = new ChunkMesh(material, 5000);
		mesh.receiveShadow = mesh.castShadow = true;
		mesh.customDepthMaterial = shadow;
		mesh.name = 'things of a game';
		mesh.onBeforeShadow = (_r, _o, _c, view) => {
			if ((view as OrthographicCamera).right > WIDE) mesh.geometry.instanceCount = 0;
		};
		mesh.onAfterShadow = () => {
			mesh.geometry.instanceCount = mesh.used;
		};
		this.mesh = mesh;
		this.object.add(mesh);
	}

	get count(): number {
		return this.things.size;
	}
	get triangles(): number {
		return this.mesh.used * 32;
	}

	/** One shape more, for whoever draws the city's own things with this. */
	shape({ id, data }: { id: number; data: Float32Array }): void {
		const at = this.library.add({ triangles: data.length / 24, data });
		this.shapes.set(id, this.library.pieces[at]!);
		this.grown = true;
	}

	/** All shapes of a game at once, in the table its worker has laid them in. */
	shelf({ shapes, table: data }: Pick<Done, 'shapes' | 'table'>): void {
		if (!data) return;
		for (const shape of shapes) this.shapes.set(shape.id, shape);
		const rows = data.length / LIBRARY_WIDTH / 4;
		this.uniforms.uLibrary.value = once(table(data, LIBRARY_WIDTH, rows));
		this.grown = false;
		this.stale = true;
	}

	add([id, shape, colour]: Float64Array): void {
		const row = this.free.pop() ?? this.things.size;
		const piece = this.shapes.get(shape!)!;
		const [from, to] = [spot(), spot()];
		const thing: Thing = { id: id!, row, piece, colour: colour!, from, to, new: true, held: null };
		this.things.set(id!, thing);
		this.data[(row * ROW + 3) * 4] = colour!;
		this.stale = true;
	}

	move([id, x, y, z, yaw, pitch, roll, size]: Float64Array): void {
		const thing = this.things.get(id!);
		if (!thing) return;
		// Out of a hand it goes on from there, and not from where it was picked up.
		const { from, to, held } = thing;
		thing.held = null;
		to.at.set(x!, y!, z!);
		wayOf(yaw!, pitch!, roll!, to.way);
		to.size = size!;
		if (thing.new || held || from.at.distanceTo(to.at) > LEAP) copy(to, from);
		thing.new = false;
	}

	hold([id, who, hand, x, y, z, yaw, pitch, roll]: Float64Array): void {
		const thing = this.things.get(id!);
		if (!thing) return;
		const { held } = thing;
		const same = held?.who === who && held?.hand === hand;
		const grip = same ? held! : { who: who!, hand: hand as 0 | 1, from: spot(), to: spot() };
		grip.to.at.set(x!, y!, z!);
		wayOf(yaw!, pitch!, roll!, grip.to.way);
		if (!same) copy(grip.to, grip.from);
		thing.held = grip;
	}

	/** Where one stands, null while somebody holds it and undefined when it is gone. */
	at(id: number): Vector3 | null | undefined {
		const thing = this.things.get(id);
		return thing && (thing.held || thing.new ? null : thing.to.at);
	}

	/** What is in somebody's hand, for whoever draws that hand. */
	*held(who: number): Generator<Grip> {
		for (const { held } of this.things.values()) if (held?.who === who) yield held;
	}

	gone(id: number): void {
		const thing = this.things.get(id);
		if (!thing) return;
		this.things.delete(id);
		this.free.push(thing.row);
		this.stale = true;
	}

	/** Everybody goes on from where they were going. */
	stepped(): void {
		for (const { from, to, held } of this.things.values()) {
			copy(to, from);
			if (held) copy(held.to, held.from);
		}
	}

	/** Writes every row for a picture between two steps. `hand` knows where hands are now. */
	draw(share: number, hand: (grip: Grip, share: number, out: Matrix4) => boolean): void {
		if (this.grown) {
			(this.uniforms.uLibrary.value as { dispose(): void } | null)?.dispose();
			this.uniforms.uLibrary.value = this.library.texture();
		}
		for (const { row, from, to, held, new: fresh } of this.things.values()) {
			let there = !fresh || !!held;
			if (held) there = hand(held, share, now);
			else
				now.compose(
					at.lerpVectors(from.at, to.at, share),
					way.slerpQuaternions(from.way, to.way, share),
					big.setScalar(from.size + (to.size - from.size) * share)
				);
			const e = now.elements;
			const o = row * ROW * 4;
			for (let r = 0; r < 3; r++)
				for (let c = 0; c < 4; c++) this.data[o + r * 4 + c] = there ? e[c * 4 + r]! : 0;
		}
		this.rows.needsUpdate = true;
		if (this.stale || this.grown) {
			this.mesh.begin();
			for (const { row, piece } of this.things.values()) this.mesh.put(row, piece);
			this.mesh.end();
		}
		this.stale = this.grown = false;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
		this.mesh.customDepthMaterial?.dispose();
		this.rows.dispose();
		(this.uniforms.uLibrary.value as { dispose(): void } | null)?.dispose();
	}
}
