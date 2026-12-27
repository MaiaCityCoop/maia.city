// The chest of bodies and clothes everybody in the halls shares: that of the fair (crowd/clothes.ts)
// and what is worn or carried only in here. It is made once, whichever hall comes first, and given
// back when nobody needs it any more.
import type { DataTexture } from 'three';
import { Library, SHELF } from '../../../people/library';
import type { Look } from '../../../people/wardrobe';
import { FairWardrobe, sewn } from '../../crowd/clothes';
import { INSTRUMENTS, instrument } from './band/instruments';
import { chickens, givenHeart } from './carried';
import { PAINT } from '../../../people/models/paint';

class HallWardrobe extends FairWardrobe {
	private readonly things = new Map<string, number>();
	constructor(private readonly shelf: Library) {
		super(shelf);
		for (const name of INSTRUMENTS) this.lay(`plays-${name}`, instrument(name));
		this.lay('chickens', chickens());
		this.lay('heart-leather', givenHeart(PAINT.bottom));
		this.lay('heart-hair', givenHeart(PAINT.hair));
	}
	/** One model for every distance. */
	private lay(name: string, shape: ReturnType<typeof instrument>): void {
		const id = this.shelf.add(shape);
		this.things.set(name, id);
		const piece = this.shelf.pieces[id]!;
		this.shelf.pieces.push(piece, piece);
	}
	override id(name: string): number {
		return this.things?.get(name) ?? super.id(name);
	}
	override worn(look: Look, name: string): number {
		return this.things.get(name) ?? super.worn(look, name);
	}
}
export type Chest = {
	readonly library: Library;
	readonly wardrobe: HallWardrobe;
	readonly texture: DataTexture;
};
/** What lies on the shelf stays there, so whoever comes back takes the same clothes again. */
let sorted: Omit<Chest, 'texture'> | undefined;
function* packed(): Generator<void, Chest> {
	if (!sorted) {
		const library = new Library(SHELF);
		sorted = { library, wardrobe: new HallWardrobe(library) };
	}
	yield;
	return { ...sorted, texture: sorted.library.texture() };
}
let kept: Chest | undefined;
let users = 0;
/** Opens it, the clothes one after the other so that no frame is long. */
export function* openChest(): Generator<void, Chest> {
	if (!kept) {
		yield* sewn();
		const own = yield* packed();
		// Another hall may have been quicker meanwhile.
		if (kept) own.texture.dispose();
		else kept = own;
	}
	return kept;
}
/** Only halls that are finished count: one that is given up half way never gives it back. */
export function holdChest(): void {
	users++;
}
export function closeChest(): void {
	if (--users > 0) return;
	kept?.texture.dispose();
	kept = undefined;
}
