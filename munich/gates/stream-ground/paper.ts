// A card of paper for parts that stream: it copies pictures into one another, and counts the bytes of
// all shapes that lie on it.
import type { Mesh, Object3D } from 'three';
import type { Eye, Part } from '../../engine/stream/contract';
import { Keeper, type Limits } from '../../engine/stream/keeper';

type Numbers = Uint8Array | Uint16Array | Float32Array;
type Picture = { image: { data: Numbers | null; width: number; height: number } };
type Kept = { data: Numbers; wide: number; high: number; many: number };

export class Paper {
	card = 0;
	private readonly pictures = new Map<unknown, Kept>();

	/** What lies in a picture, from the first piece on that was written into it. */
	of = (picture: unknown): Kept => this.pictures.get(picture)!;

	copyTextureToTexture(from: Picture, into: Picture, _: null, to: { x: number; y: number }): void {
		const { data, width, height } = from.image as { data: Numbers; width: number; height: number };
		const { width: wide, height: high, data: before } = into.image;
		const many = data.length / width / height;
		if (to.x + width > wide || to.y + height > high) throw new Error('over the edge');
		if (!this.pictures.has(into)) {
			const Kind = data.constructor as new (n: number) => Numbers;
			const own = new Kind(wide * high * many);
			if (before) own.set(before);
			this.pictures.set(into, { data: own, wide, high, many });
		}
		const { data: own } = this.of(into);
		for (let r = 0; r < height; r++) {
			const row = data.subarray(r * width * many, (r + 1) * width * many);
			own.set(row, ((to.y + r) * wide + to.x) * many);
		}
	}

	*send(object: Object3D): Generator<number, void> {
		for (const child of object.children) {
			const { geometry } = child as Mesh;
			const lists = [...Object.values(geometry.attributes), geometry.index!];
			const bytes = lists.reduce((sum, { array }) => sum + array.byteLength, 0);
			this.card += bytes;
			geometry.addEventListener('dispose', () => void (this.card -= bytes));
			yield bytes;
		}
	}
}
export const breath = () => new Promise<void>((done) => setTimeout(done));
export const eyeAt = (x: number, z: number, above = 2): Eye => ({
	...{ x, z, above, ahead: [0, -1], speed: [0, 0] }
});

/** Somebody who walks through the city with one part around them. `each` is told of every frame. */
export function walker(paper: Paper, part: Part, each: (x: number, z: number) => void) {
	const lid: Limits = { ...part.most!, asked: 2, bytes: 1e6, spare: 1000 };
	const keeper = new Keeper([part], (it) => paper.send(it), lid);
	let time = 0;
	const goes = async (x: number, z: number, above = 2) => {
		const eye = eyeAt(x, z, above);
		for (let k = 0; k < 2000; k++) {
			keeper.update(eye, (time += 500));
			each(x, z);
			await breath();
			if (k > 3 && keeper.settled(eye)) return;
		}
		throw new Error('it never came to rest');
	};
	return { keeper, goes };
}
