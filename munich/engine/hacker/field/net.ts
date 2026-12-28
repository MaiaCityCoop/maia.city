// Answers quickly how far the nearest track is: all of them as points in a net of squares, laid
// once for signals, troughs and weeds alike.
import type { Track } from './tracks';

/** Metres one square is wide, and metres between two points of a track. */
const WIDE = 5;
const APART = 1.2;
const key = (u: number, v: number): number => u * 100_000 + v;

export class Net {
	/** Three numbers for each point: x, z, and which track it belongs to. */
	private readonly squares = new Map<number, number[]>();

	constructor(tracks: readonly Track[] = []) {
		tracks.forEach((track, n) => this.add(track, n));
	}

	/** One track more. */
	add({ line }: Track, n: number): void {
		for (let i = 1; i < line.length; i++) {
			const [[ax, az], [bx, bz]] = [line[i - 1]!, line[i]!];
			const many = Math.ceil(Math.hypot(bx - ax, bz - az) / APART);
			for (let k = 0; k < many; k++)
				this.keep(ax + ((bx - ax) * k) / many, az + ((bz - az) * k) / many, n);
		}
	}

	private keep(x: number, z: number, n: number): void {
		const own = key(Math.floor(x / WIDE), Math.floor(z / WIDE));
		const list = this.squares.get(own);
		if (list) list.push(x, z, n);
		else this.squares.set(own, [x, z, n]);
	}

	/** Metres to the middle of the nearest track but `own`; a large number beyond a square. */
	near(x: number, z: number, own = -1): number {
		const [u, v] = [Math.floor(x / WIDE), Math.floor(z / WIDE)];
		let least = 1e9;
		for (let du = -1; du <= 1; du++)
			for (let dv = -1; dv <= 1; dv++) {
				const list = this.squares.get(key(u + du, v + dv));
				if (!list) continue;
				for (let i = 0; i < list.length; i += 3) {
					if (list[i + 2] === own) continue;
					least = Math.min(least, (list[i]! - x) ** 2 + (list[i + 1]! - z) ** 2);
				}
			}
		return Math.sqrt(least);
	}
}
