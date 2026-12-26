// Finds which edges of a building stand against another one: no window, no eaves there.
import { boundsOf, MM, type Path } from './clip';
import type { Shell } from './buildings';

const CELL = 24;

function inside(ring: Path, x: number, y: number): boolean {
	let hit = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const a = ring[i]!;
		const b = ring[j]!;
		if (a.Y > y !== b.Y > y && x < ((b.X - a.X) * (y - a.Y)) / (b.Y - a.Y) + a.X) hit = !hit;
	}
	return hit;
}

export class Neighbours {
	private cells = new Map<string, Shell[]>();

	constructor(shells: Shell[]) {
		for (const s of shells) {
			const b = boundsOf(s.rings);
			for (let i = Math.floor(b.minX / CELL); i <= Math.floor(b.maxX / CELL); i++)
				for (let j = Math.floor(b.minZ / CELL); j <= Math.floor(b.maxZ / CELL); j++) {
					const key = `${i},${j}`;
					const cell = this.cells.get(key);
					if (cell) cell.push(s);
					else this.cells.set(key, [s]);
				}
		}
	}

	/** The building at a point given in millimetres, other than `but`. */
	at(X: number, Y: number, but?: Shell): Shell | undefined {
		const key = `${Math.floor(X / MM / CELL)},${Math.floor(Y / MM / CELL)}`;
		return this.cells
			.get(key)
			?.find(
				(s) =>
					s !== but &&
					inside(s.rings[0]!, X, Y) &&
					!s.rings.slice(1).some((hole) => inside(hole, X, Y))
			);
	}

	/** True when most of the edge touches a neighbour at least two thirds as high. */
	against(s: Shell, a: Path[number], b: Path[number], nx: number, ny: number): boolean {
		let hits = 0;
		for (const t of [0.2, 0.5, 0.8]) {
			const X = a.X + (b.X - a.X) * t - nx * 350;
			const Y = a.Y + (b.Y - a.Y) * t - ny * 350;
			const other = this.at(X, Y, s);
			if (other && other.top > s.top * 0.66) hits++;
		}
		return hits >= 2;
	}
}
