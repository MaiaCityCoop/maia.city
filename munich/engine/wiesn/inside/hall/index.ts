// One hall with everything in it but its guests, made a few milliseconds at a time.
import { Group, type Material, type Texture, type Vector3 } from 'three';
import type { Quality } from '../../../part';
import type { Hall } from '../plan';
import { bandstand } from './band';
import { bars } from './bars';
import { canvas, ceiling } from './ceiling';
import { dress } from './dress';
import { frame } from './frame';
import { furniture } from './furniture';
import { hangings } from './hanging';
import { kitchens } from './kitchen';
import { HallLight } from './light';
import { mapOf } from './map';
import { shell } from './shell';
import { hallSigns } from './signs';
import { hallSkin } from './skin';
import { Stock } from './stock';
import { upstairs } from './upstairs';

/** Puts up all of a hall. No canvas and no renderer is needed for it, so the gate can ask. */
export function* furnish(h: Hall, stock: Stock): Generator<void> {
	stock.set(shell(h));
	yield;
	stock.set(canvas(h));
	yield;
	stock.set(ceiling(h));
	yield;
	yield* frame(h, stock);
	yield;
	const parts = [furniture, upstairs, bandstand, bars, kitchens, dress, hangings];
	for (const part of parts) {
		yield* part(h, stock);
		yield;
	}
}

/** One picture of words for all halls that stand, painted for the first and gone with the last: on a
 * phone it is 5.6 MB of the card. */
const names = { of: new Set<HallRoom>(), picture: undefined as Texture | undefined };
function namesFor(room: HallRoom): Texture {
	names.of.add(room);
	return (names.picture ??= hallSigns());
}
function doneWithNames(room: HallRoom): void {
	if (!names.of.delete(room) || names.of.size) return;
	names.picture?.dispose();
	names.picture = undefined;
}

export class HallRoom {
	readonly object = new Group();
	light!: HallLight;
	private stock = new Stock();
	private skin?: Material;
	private map?: { dispose(): void };

	constructor(readonly hall: Hall) {
		this.object.name = hall.tent.name;
		this.object.matrixAutoUpdate = false;
	}

	*raise(): Generator<void> {
		const { hall, stock } = this;
		const map = yield* mapOf(hall);
		this.map = map;
		this.light = new HallLight(hall, map);
		yield;
		yield* furnish(hall, stock);
		const words = namesFor(this);
		yield;
		const skin = hallSkin(hall, this.light, words);
		this.skin = skin;
		this.object.add(yield* stock.build(skin, 'hall'));
	}

	/** `eye` in the hall's own metres. */
	see(eye: Vector3, quality: Quality): void {
		this.stock.see(eye, quality === 'low' ? 0.5 : quality === 'medium' ? 0.8 : 1);
	}

	dispose(): void {
		this.stock.dispose();
		this.skin?.dispose();
		this.map?.dispose();
		doneWithNames(this);
	}
}
