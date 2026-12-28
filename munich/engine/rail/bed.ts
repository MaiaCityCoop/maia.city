// What the trains at Ostbahnhof run on: rails, and sleepers in ballast, those of the tracks in the
// west (hacker/field). The map's ground is ballast already and lies as high as the sleepers, so of
// their bank only the top is seen, a finger's breadth over it.
import { Group, type Mesh } from 'three';
import type { Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import { banks, bedding, GREEN, laid } from '../hacker/field/bed';
import { pointsIn } from '../hacker/field/points';
import { pixelOf, Rails, railShape } from '../hacker/field/rails';
import { type Box, lay, linesOf, SLEEPER, type Track } from '../hacker/field/tracks';
import type { Frame } from '../part';
import type { Kit } from '../parts';
import { SUNK } from './yard';

/** The tracks beside the platforms and as far as one sees them from there. */
export const STATION: Box = { west: 1960, east: 2560, north: 720, south: 1400 };
/** Metres the sleepers show over the ground: enough for the card to tell the two apart. */
export const SHOWN = 0.04;

/** Metres within which a rail and the way of a train are the same track. */
const SAME = 0.5;

/** The tracks there, a few at a time. The map's pieces are joined in one way for the trains and in
 * another here, and each is smoothed by itself: where a train runs, its way is the right one. */
export function* tracksAt(
	streets: Kit['baked']['streets'],
	land: HeightAt,
	ways: readonly Track[]
): Generator<void, Track[]> {
	const near = ways.flatMap(({ line }) =>
		line.slice(1).flatMap((b, i): [Pt, Pt][] => {
			const [x, z] = b;
			return x > STATION.west && x < STATION.east && z > STATION.north && z < STATION.south
				? [[line[i]!, b]]
				: [];
		})
	);
	const tracks = lay(linesOf(streets, STATION), (x, z) => land(x, z) - SUNK);
	for (const [n, { line }] of tracks.entries()) {
		if (n % 4 === 3) yield;
		for (const [i, p] of line.entries()) {
			let least = SAME;
			for (const [a, b] of near) {
				if (Math.abs(a[0] - p[0]) > 20 || Math.abs(a[1] - p[1]) > 20) continue;
				const [q, far] = nearest(p, a, b);
				if (far < least) [line[i], least] = [q, far];
			}
		}
	}
	return tracks;
}

/** The place between `a` and `b` that is nearest to `p`, and how far that is. */
function nearest([x, z]: Pt, [ax, az]: Pt, [bx, bz]: Pt): [Pt, number] {
	const [dx, dz] = [bx - ax, bz - az];
	const t = Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0), 1);
	const q: Pt = [ax + dx * t, az + dz * t];
	return [q, Math.hypot(q[0] - x, q[1] - z)];
}

export class Bed {
	readonly object = new Group();
	private readonly bed = bedding();
	private rails?: Rails;
	private sleepers?: Mesh;

	/** In pieces. */
	*grow(
		{ baked, height }: Pick<Kit, 'baked' | 'height'>,
		ways: readonly Track[]
	): Generator<void, void> {
		const tracks = yield* tracksAt(baked.streets, height, ways);
		yield;
		const points = yield* pointsIn(tracks);
		yield;
		this.rails = new Rails(yield* railShape(tracks, points));
		yield;
		const under = banks(tracks, (x, z) => height(x, z) - SLEEPER + SHOWN);
		this.sleepers = laid(under, this.bed.material, 'sleepers');
		this.object.add(this.rails.mesh, this.sleepers);
	}

	update(frame: Frame): void {
		if (this.rails) this.rails.pixel.value = pixelOf(frame);
		this.bed.green.value = GREEN[frame.air.season];
	}

	dispose(): void {
		this.rails?.dispose();
		this.sleepers?.geometry.dispose();
		this.bed.material.dispose();
	}
}
