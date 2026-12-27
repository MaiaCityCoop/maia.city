// The ground that long vehicles stand on or are about to roll over, laid out anew in every step:
// buses and trams see each other by it, wherever their ways meet, without a list of all crossings.

/** Metres between two marks along a body, and the size of a square of the search. */
export const MARK = 2.4;
const CELL = 4;
const ROOM = 8192;
const MASK = 4095;

export class Ground {
	readonly x = new Float32Array(ROOM);
	readonly z = new Float32Array(ROOM);
	readonly dx = new Float32Array(ROOM);
	readonly dz = new Float32Array(ROOM);
	readonly v = new Float32Array(ROOM);
	readonly who = new Int32Array(ROOM);
	/** 0 for a body; else how much right somebody has to roll over this place soon. */
	readonly right = new Float32Array(ROOM);
	private readonly head = new Int32Array(MASK + 1).fill(-1);
	private readonly next = new Int32Array(ROOM);
	private readonly used = new Int32Array(ROOM);
	private count = 0;
	/** What the last search found: numbers of marks. */
	readonly found = new Int32Array(256);

	private cell(i: number, j: number): number {
		return (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & MASK;
	}

	clear(): void {
		for (let k = 0; k < this.count; k++) this.head[this.used[k]!] = -1;
		this.count = 0;
	}

	put(who: number, p: { x: number; z: number; dx: number; dz: number }, v: number, right: number) {
		const k = this.count;
		if (k >= ROOM) return;
		const cell = this.cell(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
		this.x[k] = p.x;
		this.z[k] = p.z;
		this.dx[k] = p.dx;
		this.dz[k] = p.dz;
		this.v[k] = v;
		this.who[k] = who;
		this.right[k] = right;
		this.next[k] = this.head[cell]!;
		this.head[cell] = k;
		this.used[k] = cell;
		this.count++;
	}

	/** Marks of others closer than `r`, at most the size of a square; their numbers in `found`. */
	around(who: number, x: number, z: number, r: number): number {
		const [west, east] = [Math.floor((x - r) / CELL), Math.floor((x + r) / CELL)];
		const [north, south] = [Math.floor((z - r) / CELL), Math.floor((z + r) / CELL)];
		let n = 0;
		for (let a = west; a <= east; a++)
			for (let b = north; b <= south; b++)
				for (let k = this.head[this.cell(a, b)]!; k !== -1; k = this.next[k]!) {
					if (this.who[k] === who || n >= this.found.length) continue;
					// Two squares may share a drawer: only what really lies in this one counts here.
					if (Math.floor(this.x[k]! / CELL) !== a || Math.floor(this.z[k]! / CELL) !== b) continue;
					const [dx, dz] = [this.x[k]! - x, this.z[k]! - z];
					if (dx * dx + dz * dz < r * r) this.found[n++] = k;
				}
		return n;
	}

	/** Whether a body of somebody else stands here. */
	taken(who: number, x: number, z: number, r: number): boolean {
		const n = this.around(who, x, z, r);
		for (let k = 0; k < n; k++) if (this.right[this.found[k]!] === 0) return true;
		return false;
	}
}
