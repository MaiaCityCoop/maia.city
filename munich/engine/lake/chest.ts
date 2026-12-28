// One chest of bodies and clothes for everybody at the lake: the guests of the beer garden, the
// people of the shore and the crews of the boats. The table of models is twenty megabytes on the
// graphics card and half a second of work, the pictures for the distance are as much again; three
// groups with a chest each had all of it three times.
import type { DataTexture, IUniform, WebGLRenderer, WebGLRenderTarget } from 'three';
import { Library, SHELF, table } from '../people/library';
import { armsOf } from '../people/models/body';
import { ROWS, WIDTH } from '../people/motion/clips';
import { takePictures } from '../people/pictures';
import { shelved } from '../people/shelved';
import { fists, sleevesOf } from '../play/boats/crew/fists';
import { mouldThings, ShoreWardrobe } from './life/folk/things';
import { gardenPoses } from './seehaus/poses';

const CUTS = ['long', 'thick', 'short'] as const;
const SEXES = [
	['', 'man'],
	['-w', 'woman']
] as const;

const sleeves = (cut: (typeof CUTS)[number], sex: (typeof SEXES)[number][1]) =>
	shelved(`sleeves ${cut} ${sex}`, () => sleevesOf(armsOf(cut, 'closest', sex)));

export class Chest {
	readonly library = new Library(SHELF);
	readonly wardrobe = new ShoreWardrobe(this.library);
	/** Hands around an oar, and the sleeves that end where those begin. */
	readonly fists = this.library.add(shelved('fists', fists));
	readonly bare = new Map<string, number>();
	readonly texture: DataTexture;
	private taken?: WebGLRenderTarget;

	constructor() {
		for (const cut of CUTS)
			for (const [end, sex] of SEXES) this.bare.set(cut + end, this.library.add(sleeves(cut, sex)));
		this.texture = this.library.texture();
	}

	/** Pictures of people far away. At the tables they sit as in the garden, or an arm would end in
	 * a board; so far off nobody on a bench is told from them. */
	pictures(renderer: WebGLRenderer): WebGLRenderTarget {
		if (this.taken) return this.taken;
		const poses = table(gardenPoses(), WIDTH, ROWS);
		const uniforms: Record<string, IUniform> = {
			uLibrary: { value: this.texture },
			uPoses: { value: poses }
		};
		this.taken = takePictures(renderer, this.library, this.wardrobe, uniforms);
		poses.dispose();
		return this.taken;
	}

	dispose(): void {
		this.texture.dispose();
		this.taken?.dispose();
	}
}

let kept: Chest | undefined;
let users = 0;

/** Moulds what only this chest has, one thing at a time, for whoever builds beside a running picture:
 * asked for afterwards, the chest is a matter of copying. */
export function* mouldChest(): Generator<void> {
	if (kept) return;
	for (const cut of CUTS)
		for (const [, sex] of SEXES) {
			sleeves(cut, sex);
			yield;
		}
	shelved('fists', fists);
	yield;
	yield* mouldThings();
}

/** The chest, made when the first one asks for it. Whoever took it gives it back once. */
export function openChest(): Chest {
	users++;
	kept ??= new Chest();
	return kept;
}

export function closeChest(): void {
	if (--users > 0) return;
	kept?.dispose();
	kept = undefined;
}
