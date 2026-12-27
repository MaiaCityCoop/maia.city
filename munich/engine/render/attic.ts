// Gives back what nobody has looked at for a while. A visitor of the fair, the stadium and an
// underground hall would else carry all three on through the city, until the phone closes the page.
// The page keeps the numbers of what it gives back, so the next look sends them to the card again.
import type {
	BufferAttribute,
	BufferGeometry,
	InstancedMesh,
	InterleavedBufferAttribute,
	Material,
	Mesh,
	Object3D,
	Scene,
	Texture,
	WebGLRenderer
} from 'three';

/** Seconds a thing stays on the card after the last look at it. */
export const KEPT = 12;
/** So much longer for what nobody has seen yet: it was sent ahead, before somebody opens its door. */
const AHEAD = 40;
/** Seconds between two walks through everything that hangs in the city. */
const EVERY = 3;
/** Bytes below which it is not worth the walk back. */
const LITTLE = 32 * 1024;
/** A thing that came back so often without being seen is asked for by somebody else: it stays. */
const PATIENCE = 2;

type Numbers = { array: ArrayLike<number> & { byteLength: number }; count: number };
type Drawn = Mesh<BufferGeometry, Material | Material[]> & Partial<InstancedMesh>;
/** All that is drawn with one shape. */
type Pile = { meshes: Drawn[]; numbers: Set<Numbers>; seen: boolean };
type Note = { last: number; sent: number };
type Known = { uniforms?: Record<string, { value: unknown }> };

const several = <T>(one: T | T[]): T[] => (Array.isArray(one) ? one : [one]);
const numbersOf = (a: BufferAttribute | InterleavedBufferAttribute): Numbers =>
	('data' in a ? a.data : a) as unknown as Numbers;

/** Whether the page still has a picture's numbers, or could not send it a second time. */
function canReturn(texture: Texture): boolean {
	const { isRenderTargetTexture } = texture as { isRenderTargetTexture?: boolean };
	if (isRenderTargetTexture || !(texture.version > 0)) return false;
	const { image } = texture as { image: unknown };
	const has = (it: unknown) => {
		const { data, width = 0 } = (it ?? {}) as { data?: unknown; width?: number };
		return width > 0 && data !== null;
	};
	if ((texture as { isCompressedTexture?: boolean }).isCompressedTexture) return false;
	return Array.isArray(image) ? image.length > 0 && image.every(has) : has(image);
}

/** Whoever comes back may write a row or two before the first look, and three would send those rows
 * alone, into a picture that is empty by now. So the next time all of it is sent. */
function whole(texture: Texture): void {
	const ranges = texture.updateRanges;
	const { onUpdate } = texture;
	texture.updateRanges = Object.assign([], { push: () => 0 });
	texture.onUpdate = (it) => {
		ranges.length = 0;
		texture.updateRanges = ranges;
		texture.onUpdate = onUpdate;
		onUpdate?.(it);
	};
}

export class Attic {
	/** Shapes and pictures given back so far. */
	given = 0;
	private readonly notes = new WeakMap<object, Note>();
	private next = 0;

	constructor(
		private readonly renderer: WebGLRenderer,
		private readonly scene: Scene
	) {}

	/** To be called after a frame; `now` in seconds. Not while the whole city is hidden: whoever
	 * leaves a room wants it back at once. */
	step(now: number): void {
		if (now < this.next && now > this.next - 2 * EVERY) return;
		this.next = now + EVERY;
		const piles = this.piles();
		this.shapes(piles, now);
		this.pictures(piles, now);
	}

	private piles(): Map<BufferGeometry, Pile> {
		const all = new Map<BufferGeometry, Pile>();
		const walk = (o: Object3D, above: boolean) => {
			const seen = above && o.visible;
			const { geometry, material } = o as Drawn;
			if (geometry && material) {
				const pile = all.get(geometry) ?? { meshes: [], numbers: new Set(), seen: false };
				all.set(geometry, pile);
				pile.meshes.push(o as Drawn);
				pile.seen ||= seen;
			}
			for (const child of o.children) walk(child, seen);
		};
		walk(this.scene, true);
		for (const [geometry, { meshes, numbers }] of all) {
			for (const a of Object.values(geometry.attributes)) numbers.add(numbersOf(a));
			if (geometry.index) numbers.add(numbersOf(geometry.index));
			for (const { instanceMatrix, instanceColor } of meshes)
				for (const a of [instanceMatrix, instanceColor]) if (a) numbers.add(numbersOf(a));
		}
		return all;
	}

	/** Whether nobody has looked at it for long enough; whatever is seen begins anew. */
	private stale(it: object, seen: boolean, now: number): boolean {
		const note = this.notes.get(it);
		if (!note || seen) {
			this.notes.set(it, { last: seen ? now : now + AHEAD, sent: 0 });
			return false;
		}
		return now - note.last >= KEPT && note.sent < PATIENCE;
	}

	private shapes(piles: Map<BufferGeometry, Pile>, now: number): void {
		const held = new Set<Numbers>();
		let going = [...piles].filter(([geometry, { meshes, numbers, seen }]) => {
			let bytes = 0;
			for (const { array } of numbers) bytes += array?.byteLength ?? 0;
			const complete = [...numbers].every(({ array, count }) => array?.length > 0 || !count);
			const special = meshes.some(
				(m) => m.morphTexture || (m as { isBatchedMesh?: boolean }).isBatchedMesh
			);
			const goes = this.stale(geometry, seen, now) && complete && !special && bytes >= LITTLE;
			if (!goes) for (const n of numbers) held.add(n);
			return goes;
		});
		// Numbers that something else is still drawn from hold back everything they belong to.
		for (let before = -1; before !== going.length; ) {
			before = going.length;
			going = going.filter(([, { numbers }]) => {
				const free = [...numbers].every((n) => !held.has(n));
				if (!free) for (const n of numbers) held.add(n);
				return free;
			});
		}
		const { memory } = this.renderer.info;
		for (const [geometry, { meshes }] of going) {
			const before = memory.geometries;
			// Not its own dispose(): that would throw away more than the card's copy.
			for (const mesh of meshes)
				if (mesh.isInstancedMesh) mesh.dispatchEvent({ type: 'dispose' } as never);
			geometry.dispose();
			this.count(geometry, memory.geometries < before);
		}
	}

	private count(it: object, was: boolean): void {
		if (!was) return;
		this.given++;
		this.notes.get(it)!.sent++;
	}

	private pictures(piles: Map<BufferGeometry, Pile>, now: number): void {
		const seenBy = new Map<Material, boolean>();
		for (const { meshes, seen } of piles.values())
			for (const material of meshes.flatMap((m) => several(m.material)))
				seenBy.set(material, seen || !!seenBy.get(material));
		const wanted = new Map<Texture, boolean>();
		for (const [material, seen] of seenBy)
			for (const texture of this.picturesOf(material))
				wanted.set(texture, seen || !!wanted.get(texture));
		const { memory } = this.renderer.info;
		for (const [texture, seen] of wanted) {
			if (!this.stale(texture, seen, now) || !canReturn(texture)) continue;
			const before = memory.textures;
			texture.dispose();
			const was = memory.textures < before;
			if (was) whole(texture);
			this.count(texture, was);
		}
	}

	private picturesOf(material: Material): Texture[] {
		const { uniforms = {} } = this.renderer.properties.get(material) as Known;
		const held = Object.values(uniforms).flatMap(({ value }) => value);
		return [...Object.values(material), ...held].filter(
			(it): it is Texture => !!(it as Texture | null)?.isTexture
		);
	}
}
