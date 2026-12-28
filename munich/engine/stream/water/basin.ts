// The pictures of the water around the eye: room for so many squares on the card and no more. They
// come tile by tile and are given a free slot, a few a frame; a tile is seen and cut out of the ground
// in the frame in which the last of its squares is there.
import { DataTexture, FloatType, HalfFloatType, RGBAFormat, RGFormat, Vector2 } from 'three';
import type { WebGLRenderer } from 'three';
import type { WaterMeta } from '../../water/file';
import { ACROSS, exact, smooth } from '../../water/sheet';
import { DOTS, SIDE } from './data';
import { cornerIn, type Drawn } from './pour';

/** Squares there is room for: 5.8 MB that stand as long as there is water within reach, and are not in
 * the lid. They are enough wherever one stands (gates/stream-water-card.test.ts). */
export const ROOM = 7 * ACROSS;
/** Squares sent in one frame. */
const A_FRAME = 10;

type Tile = { drawn: Drawn; slots: number[]; done: number };
type Pictures = { flow: DataTexture; bed: DataTexture; index: DataTexture };
/** What is read in the place of the pictures while no water is near: a dot of land. */
const NONE = {
	flow: () => new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat),
	bed: () => new DataTexture(new Uint16Array([0, 0, 0xca00, 0]), 1, 1, RGBAFormat, HalfFloatType)
};

export class Basin {
	/** The water's height in each slot, NaN where none lies. */
	readonly bases = new Float32Array(ROOM).fill(Number.NaN);
	readonly gnawed = new Uint8Array(ROOM);
	readonly pictures: Pictures;
	/** Told which two pictures are read from now on: the large ones are on the card only while there is
	 * water near, for nobody on Marienplatz sees a river. */
	onPictures?: (now: Pick<Pictures, 'flow' | 'bed'>) => void;
	private readonly none: Pick<Pictures, 'flow' | 'bed'>;
	private awake = false;
	/** Told where the square lies that a slot holds from now on. */
	onSlot?: (slot: number, corner: readonly [x: number, z: number]) => void;
	private readonly free = Array.from({ length: ROOM }, (_, i) => ROOM - 1 - i);
	private readonly held = new Map<string, Tile>();
	private readonly coming: Tile[] = [];
	private readonly to = new Vector2();

	constructor(
		private readonly renderer: Pick<WebGLRenderer, 'copyTextureToTexture'>,
		readonly meta: WaterMeta
	) {
		const [w, h] = [ACROSS * SIDE, (ROOM / ACROSS) * SIDE];
		const none = new Float32Array(meta.wide * meta.high * 2);
		for (let i = 0; i < none.length; i += 2) none[i] = -1;
		this.none = { flow: smooth(NONE.flow()), bed: smooth(NONE.bed()) };
		this.pictures = {
			flow: empty(smooth(new DataTexture(null, w, h, RGBAFormat))),
			bed: empty(smooth(new DataTexture(null, w, h, RGBAFormat, HalfFloatType))),
			index: exact(new DataTexture(none, meta.wide, meta.high, RGFormat, FloatType))
		};
	}

	/** A tile has come: its squares are given a place, and sent in the next frames. */
	add(id: string, drawn: Drawn): void {
		const tile = { drawn, slots: [], done: 0 };
		this.held.set(id, tile);
		this.coming.push(tile);
	}

	delete(id: string): void {
		const tile = this.held.get(id);
		if (!tile) return;
		this.held.delete(id);
		const late = this.coming.indexOf(tile);
		if (late >= 0) this.coming.splice(late, 1);
		tile.slots.forEach((slot, k) => {
			this.free.push(slot);
			if (late >= 0) return;
			this.bases[slot] = Number.NaN;
			this.tell(tile.drawn.at[k]!, -1, 0);
		});
		this.sleep();
	}

	/** One frame's share of what has come; true when a tile is whole. */
	pour(): boolean {
		const [tile] = this.coming;
		if (!tile) return false;
		const { drawn, slots } = tile;
		// Should there be no room all the same, it waits until others go, and the painted river stays.
		if (slots.length + this.free.length < drawn.at.length) return false;
		while (slots.length < drawn.at.length) slots.push(this.free.pop()!);
		if (!this.awake) this.onPictures?.(this.pictures);
		this.awake = true;
		for (let n = 0; n < A_FRAME && tile.done < slots.length; n++, tile.done++)
			this.send(slots[tile.done]!, drawn, tile.done);
		if (tile.done < slots.length) return false;
		this.coming.shift();
		slots.forEach((slot, k) => {
			this.bases[slot] = drawn.base[k]!;
			this.gnawed[slot] = drawn.gnawed[k]!;
			this.tell(drawn.at[k]!, slot, drawn.base[k]!);
			this.onSlot?.(slot, cornerIn(this.meta)(drawn.at[k]!));
		});
		// The card has them; only the lists that are asked for stay.
		drawn.flow = new Uint8Array(0);
		drawn.bed = new Uint16Array(0);
		return true;
	}

	/** The last tile has gone, and the card gets the room of its pictures back. */
	sleep(): void {
		if (this.held.size) return;
		this.awake = false;
		this.onPictures?.(this.none);
		this.pictures.flow.dispose();
		this.pictures.bed.dispose();
	}

	/** Whether all squares of a tile are there. */
	has(id: string): boolean {
		const tile = this.held.get(id);
		return !!tile && !this.coming.includes(tile);
	}
	/** Whether nothing waits any more. */
	get still(): boolean {
		return !this.coming.length;
	}
	get used(): number {
		return ROOM - this.free.length;
	}

	/** Two copies into the pictures. */
	private send(slot: number, { flow, bed }: Drawn, k: number): void {
		const to = this.to.set((slot % ACROSS) * SIDE, Math.floor(slot / ACROSS) * SIDE);
		const own = [k * DOTS * 4, (k + 1) * DOTS * 4] as const;
		this.copy(new DataTexture(flow.subarray(...own), SIDE, SIDE, RGBAFormat), 'flow', to);
		const half = new DataTexture(bed.subarray(...own), SIDE, SIDE, RGBAFormat, HalfFloatType);
		this.copy(half, 'bed', to);
	}

	/** Which slot a place of the frame shows from now on. */
	private tell(place: number, slot: number, base: number): void {
		const { wide } = this.meta;
		const one = new DataTexture(Float32Array.of(slot, base), 1, 1, RGFormat, FloatType);
		this.copy(one, 'index', this.to.set(place % wide, Math.floor(place / wide)));
	}

	private copy(from: DataTexture, name: keyof Pictures, to: Vector2): void {
		from.needsUpdate = true;
		this.renderer.copyTextureToTexture(from, this.pictures[name], null, to);
		from.dispose();
	}
}

/** The card makes room for it, and nothing is sent. */
function empty(picture: DataTexture): DataTexture {
	picture.source.dataReady = false;
	return picture;
}
