// The printed sheets of the stops nearest to the eye, and the lamps of the nearest boards. Only a
// few exist: whoever walks on takes them along to the next stop.
import {
	BufferAttribute,
	BufferGeometry,
	CanvasTexture,
	LinearMipmapLinearFilter,
	Mesh,
	MeshStandardMaterial,
	SRGBColorSpace
} from 'three';
import type { Stand } from '..';
import { roads } from '../../render/carry';
import { weathered } from '../../surface';
import { type Box, drawBoard, drawFlag, drawName, drawTimes, wordsOn } from './draw';
import { BOARD, FLAG, NAME, PROUD, SHEET } from './model';
import { nextAt, type Plate, platesOf } from './plates';
import { turned } from './solid';

/** A stand with the height of its pavement. */
export type Placed = Stand & { y: number };

const [WIDE, HIGH] = [1024, 956];
const ON_FLAG: Box = [0, 0, 460, 376];
const ON_SHEET: [Box, Box] = [
	[464, 0, 560, 700],
	[0, 380, 460, 575]
];
const ON_NAME: Box = [464, 704, 560, 37];

type Pt = readonly [number, number];

/** Rectangles standing in the street, each with its part of a picture. */
class Quads {
	readonly at: number[] = [];
	readonly normal: number[] = [];
	readonly uv: number[] = [];
	readonly index: number[] = [];

	constructor(
		private readonly wide: number,
		private readonly high: number
	) {}

	/** `right` is the way its text runs, level; the plate looks to the right hand of that. */
	add(middle: readonly [number, number, number], right: Pt, w: number, h: number, box: Box): void {
		const from = this.at.length / 3;
		for (const [u, v] of [
			[0, 0],
			[1, 0],
			[1, 1],
			[0, 1]
		] as const) {
			this.at.push(
				middle[0] + right[0] * (u - 0.5) * w,
				middle[1] + (v - 0.5) * h,
				middle[2] + right[1] * (u - 0.5) * w
			);
			this.normal.push(-right[1], 0, right[0]);
			this.uv.push((box[0] + u * box[2]) / this.wide, 1 - (box[1] + (1 - v) * box[3]) / this.high);
		}
		this.index.push(from, from + 1, from + 2, from, from + 2, from + 3);
	}

	into(g: BufferGeometry): void {
		g.setAttribute('position', new BufferAttribute(new Float32Array(this.at), 3));
		g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
		g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
		g.setIndex(this.index);
		g.computeBoundingSphere();
	}
}

/** A picture `wide` and `high` for whoever draws on it; a phone keeps it at half that size. */
function canvas(wide: number, high: number) {
	if (typeof document === 'undefined') return null;
	const c = document.createElement('canvas');
	const share = roads.written;
	[c.width, c.height] = [wide * share, high * share];
	const texture = new CanvasTexture(c);
	texture.colorSpace = SRGBColorSpace;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.anisotropy = 8;
	const g = c.getContext('2d')!;
	g.scale(share, share);
	return { g, texture };
}

/** Front and back of a plate at (x, y) beside a post, looking along the road both ways. */
function both(
	q: Quads,
	{ heading, left }: Placed,
	base: Pt,
	p: { x: number; y: number; w: number; h: number },
	proud: number,
	boxes: readonly [Box, Box]
): void {
	const side = left ? -1 : 1;
	for (const [i, face] of [1, -1].entries()) {
		const [x, z] = turned(heading, p.x * side, face * proud);
		const right = turned(heading, face, 0);
		q.add([base[0] + x, p.y, base[1] + z], right, p.w, p.h, boxes[i as 0 | 1]);
	}
}

/** One stop's own prints: its sign, its timetable and the name over its shelter. */
export class Print {
	readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
	stand: Placed | null = null;
	private readonly sheet = canvas(WIDE, HIGH);

	constructor() {
		const material = new MeshStandardMaterial({ roughness: 0.42 });
		material.map = this.sheet?.texture ?? null;
		this.mesh = new Mesh(new BufferGeometry(), weathered(material, { soak: 0.04, snow: false }));
		this.mesh.name = 'prints of a stop';
		this.mesh.receiveShadow = true;
		this.mesh.visible = false;
	}

	show(stand: Placed): void {
		this.stand = stand;
		this.mesh.visible = true;
		this.mesh.position.set(stand.x, stand.y, stand.z);
		const q = new Quads(WIDE, HIGH);
		both(q, stand, [0, 0], FLAG, PROUD.flag, [ON_FLAG, ON_FLAG]);
		both(q, stand, [0, 0], SHEET, PROUD.sheet, ON_SHEET);
		if (stand.shelter) {
			// Over the edge of the roof that looks at the road.
			const side = stand.left ? -1 : 1;
			const [x, z] = turned(stand.heading, side * -0.984, 0);
			const [sx, sz] = [stand.shelter[0] - stand.x, stand.shelter[1] - stand.z];
			const right = turned(stand.heading, 0, side);
			q.add([sx + x, NAME.y, sz + z], right, NAME.w, NAME.h, ON_NAME);
		}
		q.into(this.mesh.geometry);
		if (this.sheet) this.paint(this.sheet.g, stand, platesOf(stand));
	}

	private paint(g: CanvasRenderingContext2D, stand: Placed, plates: Plate[]): void {
		drawFlag(g, stand.name, plates, ON_FLAG);
		// The lines with the most departures in front, the others behind.
		const busy = [...plates].sort((a, b) => b.times.length - a.times.length);
		drawTimes(g, stand.name, busy.slice(0, 3), ON_SHEET[0]);
		drawTimes(g, stand.name, busy.length > 3 ? busy.slice(3, 6) : busy, ON_SHEET[1]);
		drawName(g, stand.name, ON_NAME);
		this.sheet!.texture.needsUpdate = true;
	}

	hide(): void {
		this.stand = null;
		this.mesh.visible = false;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
		this.sheet?.texture.dispose();
	}
}

const [LAMPS, TALL, ROWS] = [512, 192, 4];

/** The lamps of the nearest boards, all in one picture. */
export class Boards {
	readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
	private readonly sheet;
	private stands: Placed[] = [];
	private readonly says: string[] = [];
	private second = -1;

	constructor(private readonly most: number) {
		this.sheet = canvas(LAMPS, TALL * most);
		const material = new MeshStandardMaterial({ color: 0x050505, roughness: 0.3 });
		material.emissive.set(0xffffff);
		material.emissiveMap = this.sheet?.texture ?? null;
		this.mesh = new Mesh(new BufferGeometry(), weathered(material, { soak: 0, snow: false }));
		this.mesh.name = 'lamps of the boards';
		this.mesh.visible = false;
	}

	show(stands: Placed[]): void {
		this.stands = stands;
		this.says.length = 0;
		this.mesh.visible = stands.length > 0;
		if (!stands.length) return;
		const [first] = stands as [Placed];
		this.mesh.position.set(first.x, first.y, first.z);
		const q = new Quads(LAMPS, TALL * this.most);
		stands.forEach((s, i) => {
			const base: Pt = [s.board![0] - first.x, s.board![1] - first.z];
			const box: Box = [0, i * TALL, LAMPS, TALL];
			const y = BOARD.y + s.y - first.y;
			both(q, s, base, { ...BOARD, y }, PROUD.board, [box, box]);
		});
		q.into(this.mesh.geometry);
	}

	/** Paints a board again only when a word on it has changed. */
	tell(now: number, night: number): void {
		this.mesh.material.emissiveIntensity = 3.2 - 2 * night;
		// Nothing on a board changes within a second.
		if (this.says.length && Math.floor(now) === this.second) return;
		this.second = Math.floor(now);
		let changed = false;
		this.stands.forEach((s, i) => {
			const list = nextAt(s, now, ROWS);
			const says = wordsOn(list);
			if (this.says[i] === says) return;
			this.says[i] = says;
			if (!this.sheet) return;
			drawBoard(this.sheet.g, list, [0, i * TALL, LAMPS, TALL], ROWS);
			changed = true;
		});
		if (changed) this.sheet!.texture.needsUpdate = true;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
		this.sheet?.texture.dispose();
	}
}
