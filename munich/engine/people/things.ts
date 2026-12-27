// All street furniture in one draw call. The library holds each model near and far; this decides
// every frame which things are in view and close enough to be worth their triangles.
import { type Camera, type DataTexture, DoubleSide, Group, type IUniform } from 'three';
import { MeshStandardMaterial, Vector3 } from 'three';
import type { HeightAt } from '../../city/height';
import type { Frame } from '../part';
import { weathered } from '../surface';
import { CATALOG, KINDS, type Thing } from './catalog';
import { ChunkMesh } from './chunks';
import type { Floor } from './floor';
import { graft, shadowOf } from './graft';
import { type Library, type Piece, table } from './library';
import { chanceAt } from './random';
import {
	PER_THING,
	THING_BODY,
	THING_COLOUR,
	THING_GLOW,
	THING_HEAD,
	THING_ROUGH,
	THING_ROW,
	THING_SKIN
} from './thing-glsl';

const CELL = 40;
/** Half a cell's diagonal and a bit, for what reaches over its edge. */
const ROUND = CELL * 0.8;
/** Metres up to which a thing throws a shadow of its own, and the farthest one is seen. */
const SHADOWS = 50;
const SEEN = 900;

type Cell = { x: number; z: number; from: number; to: number };

export class Things {
	readonly object = new Group();
	readonly drawn: ChunkMesh;
	readonly shadows: ChunkMesh;
	readonly list: Thing[];
	/** x, y, z, heading; long, tint, trim, extra; seed, whether it is taken in for the winter. */
	readonly rows: Float32Array;
	private readonly texture: DataTexture;
	private readonly cells: Cell[] = [];
	private readonly kinds: Uint8Array;
	private readonly fine: Piece[] = [];
	private readonly plain: Piece[] = [];
	private readonly specks: Piece[] = [];
	private readonly ahead = new Vector3();
	private readonly right = new Vector3();
	private readonly up = new Vector3();

	constructor(
		things: Thing[],
		library: Library,
		floor: Floor,
		height: HeightAt,
		uniforms: Record<string, IUniform>
	) {
		for (const kind of KINDS) {
			const { make, speck } = CATALOG[kind];
			this.fine.push(library.pieces[library.add(make(true))]!);
			this.plain.push(library.pieces[library.add(make(false))]!);
			this.specks.push(
				speck ? library.pieces[library.add(speck())]! : this.plain[this.plain.length - 1]!
			);
		}
		const cell = (t: Thing) => Math.floor(t.x / CELL) * 4096 + Math.floor(t.z / CELL);
		this.list = [...things].sort((a, b) => cell(a) - cell(b));
		this.kinds = Uint8Array.from(this.list, (t) => KINDS.indexOf(t.kind));
		const width = THING_ROW * PER_THING;
		const high = Math.max(Math.ceil(this.list.length / THING_ROW), 1);
		this.rows = new Float32Array(width * high * 4);
		this.list.forEach((t, i) => {
			this.write(t, i, height(t.x, t.z) + floor.lift(t.x, t.z) + t.y);
			const last = this.cells[this.cells.length - 1];
			if (last && cell(this.list[last.from]!) === cell(t)) last.to = i + 1;
			else this.cells.push({ x: middle(t.x), z: middle(t.z), from: i, to: i + 1 });
		});
		this.texture = table(this.rows, width, high);
		const lit = this.material({ ...uniforms, uThings: { value: this.texture } });
		this.drawn = new ChunkMesh(lit.surface, 9000);
		this.drawn.receiveShadow = true;
		this.shadows = new ChunkMesh(lit.surface, 3500).castOnly(lit.shadow, 170);
		// film/solid.ts looks at what stands, and finds it by this name.
		this.object.name = 'furniture of the streets';
		this.object.add(this.drawn, this.shadows);
	}

	private write(t: Thing, i: number, y: number): void {
		this.rows.set(
			[
				t.x,
				y,
				t.z,
				t.heading,
				t.long,
				t.tint,
				t.trim,
				t.extra,
				chanceAt(t.x, t.z, 11),
				Number(t.summer)
			],
			i * PER_THING * 4
		);
	}

	private material(uniforms: Record<string, IUniform>) {
		const g = { name: 'things', uniforms, head: THING_HEAD, body: THING_BODY };
		const plain = new MeshStandardMaterial({
			metalness: 1,
			side: DoubleSide,
			alphaToCoverage: true
		});
		const surface = weathered(plain, {
			soak: 0.18,
			film: 0.12,
			head: THING_SKIN,
			colour: THING_COLOUR,
			rough: THING_ROUGH,
			glow: THING_GLOW
		});
		return { surface: graft(surface, g), shadow: shadowOf(g) };
	}

	update(frame: Frame): void {
		this.drawn.begin();
		this.shadows.begin();
		this.choose(frame.camera, frame.air.season === 'winter');
		this.drawn.end();
		this.shadows.end();
	}

	private choose(camera: Camera, winter: boolean): void {
		const e = camera.matrixWorld.elements;
		this.right.set(e[0]!, e[1]!, e[2]!);
		this.up.set(e[4]!, e[5]!, e[6]!);
		this.ahead.set(-e[8]!, -e[9]!, -e[10]!);
		const lens = camera.projectionMatrix.elements;
		// A long lens brings things nearer than they are.
		const zoom = Math.max(lens[5]! / 2.6, 0.7);
		for (const cell of this.cells) {
			const far = Math.hypot(cell.x - e[12]!, cell.z - e[14]!);
			if (far - ROUND > SEEN * zoom) continue;
			// From above, a cell's own depth is not known yet, so only level views skip whole cells.
			if (
				far > ROUND + SHADOWS &&
				this.ahead.y > -0.3 &&
				!this.inView(cell.x, e[13]!, cell.z, e, lens, ROUND, true)
			)
				continue;
			for (let i = cell.from; i < cell.to; i++) this.consider(i, e, lens, zoom, winter);
		}
	}

	private consider(i: number, e: number[], lens: number[], zoom: number, winter: boolean): void {
		const at = i * PER_THING * 4;
		const { rows } = this;
		if (winter && rows[at + 9]! > 0) return;
		const [x, y, z] = [rows[at]!, rows[at + 1]!, rows[at + 2]!];
		const kind = this.kinds[i]!;
		const rule = CATALOG[KINDS[kind]!];
		const far = Math.hypot(x - e[12]!, y - e[13]!, z - e[14]!) / zoom;
		if (far > rule.seen) return;
		if (far < SHADOWS && rule.room > 0) this.shadows.put(i, this.plain[kind]!);
		const reach = Math.max(rule.reach, rows[at + 4]! / 2);
		if (!this.inView(x, y + rule.reach / 2, z, e, lens, reach, false)) return;
		const model = far < rule.fine ? this.fine : far < rule.fine * 2.6 ? this.plain : this.specks;
		this.drawn.put(i, model[kind]!);
	}

	/** Whether a ball around a point shows in the picture; `flat` ignores how high it is. */
	private inView(
		x: number,
		y: number,
		z: number,
		e: number[],
		lens: number[],
		r: number,
		flat: boolean
	): boolean {
		const dx = x - e[12]!;
		const dy = y - e[13]!;
		const dz = z - e[14]!;
		const deep = dx * this.ahead.x + dy * this.ahead.y + dz * this.ahead.z;
		if (deep < -r) return false;
		const across = Math.abs(dx * this.right.x + dy * this.right.y + dz * this.right.z);
		if (across * lens[0]! > deep + r * (lens[0]! + 1)) return false;
		if (flat) return true;
		const high = Math.abs(dx * this.up.x + dy * this.up.y + dz * this.up.z);
		return high * lens[5]! <= deep + r * (lens[5]! + 1);
	}

	dispose(): void {
		for (const mesh of [this.drawn, this.shadows]) {
			mesh.geometry.dispose();
			mesh.material.dispose();
			mesh.customDepthMaterial?.dispose();
		}
		this.texture.dispose();
	}
}

const middle = (v: number) => (Math.floor(v / CELL) + 0.5) * CELL;
