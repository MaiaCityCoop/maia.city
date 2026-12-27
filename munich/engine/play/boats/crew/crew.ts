// Everyone at the hire and on the lake, in one draw call and one more for their shadows. A person
// is a row of numbers: fifteen bones, the boat they sit in, their colours.
import { DoubleSide, type Matrix4, MeshStandardMaterial, Object3D } from 'three';
import type { Season } from '../../../../film/types';
import { CHUNK_HEAD, ChunkMesh } from '../../../people/chunks';
import { someone } from '../../../people/crowd';
import { graft, type Graft, shadowOf } from '../../../people/graft';
import { Library, READ_LIBRARY, table } from '../../../people/library';
import { packed, PLAIN as PLAIN_BUILD } from '../../../people/build';
import { armsOf } from '../../../people/models/body';
import { chance } from '../../../people/random';
import { COLOUR, LIGHT, RELIEF, ROUGH, SKIN } from '../../../people/skin';
import { type Look, lookOf, Wardrobe } from '../../../people/wardrobe';
import { weathered } from '../../../surface';
import { newSitting, settle, type Sitting } from './body';
import { fists, sleevesOf } from './fists';
import { AT, HEAD, PAINTED, PLACE, WIDTH } from './skin';

export type Someone = {
	seed: number;
	child?: boolean;
	hat?: boolean;
};
type Worn = { close: number[]; near: number[]; far: number[]; head: boolean[]; shade: number[] };

const CUTS = ['long', 'thick', 'short'] as const;
const SEXES = [
	['', 'man'],
	['-w', 'woman']
] as const;
/** Metres: whoever is nearer is made of the finest pieces, then of fine and plain ones. */
const [CLOSE, NEAR, PLAIN, SHADED] = [4.5, 11, 26, 45];

const isDark = (c: number): boolean => ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255) < 190;

export class Crew {
	readonly object = new Object3D();
	readonly sitting: Sitting = newSitting();
	private readonly library = new Library();
	private readonly wardrobe = new Wardrobe(this.library);
	private readonly fists: number;
	private readonly bare = new Map<string, number>();
	private readonly closest: Uint16Array;
	private readonly bodies: ChunkMesh;
	private readonly shades: ChunkMesh;
	private readonly worn: Worn[] = [];
	private readonly looks: Look[] = [];
	private readonly rows;
	private readonly data: Float32Array;
	private season?: Season;

	constructor(private readonly people: readonly Someone[]) {
		this.fists = this.library.add(fists());
		for (const cut of CUTS)
			for (const [end, sex] of SEXES)
				this.bare.set(cut + end, this.library.add(sleevesOf(armsOf(cut, 'closest', sex))));
		this.closest = this.wardrobe.closest();
		this.data = new Float32Array(WIDTH * people.length * 4);
		this.rows = table(this.data, WIDTH, people.length);
		const g: Graft = {
			name: 'crew',
			uniforms: { uCrew: { value: this.rows }, uLibrary: { value: this.library.texture() } },
			head: `${CHUNK_HEAD}\n${READ_LIBRARY}\n${HEAD}`,
			body: PLACE + PAINTED,
			...{ normal: RELIEF, light: LIGHT }
		};
		const material = graft(
			weathered(new MeshStandardMaterial({ side: DoubleSide }), {
				...{ soak: 0.3, film: 0.6, snow: false, head: SKIN, colour: COLOUR, rough: ROUGH }
			}),
			g
		);
		this.bodies = new ChunkMesh(material, 9000);
		this.bodies.receiveShadow = true;
		this.bodies.renderOrder = -2;
		this.bodies.name = 'crew';
		// Whoever throws the shadow is a little thinner than the picture, or skin speckles itself:
		// by a finger's width on arms and backs, by a hair on the fingers.
		const thin = shadowOf({
			...g,
			name: 'crew thin',
			body: `${g.body}
			float thinHand = step(0.12, abs(vRest.x)) * smoothstep(0.9, 0.85, vRest.y);
			placeNow -= normalNow * mix(0.016, 0.005, thinHand);`
		});
		this.shades = new ChunkMesh(material, 3000).castOnly(thin, 90);
		this.object.add(this.bodies, this.shades);
	}

	get count(): number {
		return this.people.length;
	}

	/** Everyone dresses for the season; nothing happens while it stays the same. */
	dress(season: Season): void {
		if (season === this.season) return;
		this.season = season;
		this.people.forEach((p, i) => {
			const look = this.look(p, season);
			if (p.hat) look.pieces = look.pieces.map((n) => (n.startsWith('hair-') ? 'hair-sunhat' : n));
			this.looks[i] = look;
			this.worn[i] = this.outfit(look);
			const row = (i * WIDTH + AT.colours) * 4;
			this.data.set(look.colours, row);
			// The sign of the build tells shirts and dresses, which may have a pattern, from the rest.
			const light = look.pieces.some((n) => n === 'shirt' || n === 'dress') ? 1 : -1;
			const build = packed(look.girth, look.build ?? PLAIN_BUILD) * light;
			this.data.set([chance(p.seed, 7), 1, build, look.head], (i * WIDTH + AT.more) * 4);
		});
	}

	/** In summer few go out on the water in black: most of those who would look again. */
	private look({ seed, child }: Someone, season: Season): Look {
		const at = (k: number) =>
			lookOf(someone(seed + k * 977, { kind: child ? 'child' : 'adult', seated: true }), season);
		let look = at(0);
		const again = season === 'summer' && chance(seed, 8) < 0.75 ? 3 : 0;
		for (let k = 1; k <= again && isDark(look.colours[2]!); k++) look = at(k);
		return look;
	}

	private outfit(look: Look): Worn {
		const names = look.pieces;
		const own = names.map((n) => this.wardrobe.worn(look, n));
		// Arms that hold an oar come without the hands that hang down at rest.
		const arms = names.map((n) => this.bare.get(look.woman ? `${n}-w` : n));
		const near = [...own.map((id, k) => arms[k] ?? id), this.fists];
		return {
			near,
			close: near.map((id) => this.closest[id] || id),
			far: own,
			head: [...names.map((n) => /^(head|hair-|glasses|sunglasses)/.test(n)), false],
			// Near by the arms on the oars throw the shadow, not the plain arms of the far model.
			shade: [...own.map((id, k) => arms[k] ?? id + 1), this.fists]
		};
	}

	begin(): void {
		this.bodies.begin();
		this.shades.begin();
	}

	/** The body to be posed for a person; hand it back to put(). */
	body(i: number): Sitting {
		const look = this.looks[i]!;
		const { sitting } = this;
		sitting.scale = look.scale;
		sitting.girth = look.girth;
		sitting.head = look.head;
		// The same whole steps as in the shader, or fists would leave the oar.
		sitting.shoulders = Math.round(look.build?.shoulders ?? 0) * 0.032;
		return sitting;
	}

	/** Seats a person in a boat, `far` metres from the eye. Whoever looks out of a head does not
	 * see it; it only throws its shadow. */
	put(i: number, boat: Matrix4, far: number, headless = false): void {
		const row = i * WIDTH * 4;
		settle(this.sitting, this.data, row);
		const e = boat.elements;
		for (let r = 0; r < 3; r++)
			for (let c = 0; c < 4; c++) this.data[row + (AT.boat + r) * 4 + c] = e[c * 4 + r]!;
		const { close, near, far: plain, head, shade } = this.worn[i]!;
		const { pieces } = this.library;
		if (far < NEAR) {
			const all = far < CLOSE ? close : near;
			for (let k = 0; k < all.length; k++)
				if (!headless || !head[k]) this.bodies.put(i, pieces[all[k]!]!);
		} else {
			const less = far < PLAIN ? 1 : 2;
			for (let k = 0; k < plain.length; k++) this.bodies.put(i, pieces[plain[k]! + less]!);
		}
		if (far < NEAR) for (let k = 0; k < shade.length; k++) this.shades.put(i, pieces[shade[k]!]!);
		else if (far < SHADED)
			for (let k = 0; k < plain.length; k++) this.shades.put(i, pieces[plain[k]! + 1]!);
	}

	end(): void {
		this.bodies.end();
		this.shades.end();
		this.rows.needsUpdate = true;
	}

	dispose(): void {
		for (const mesh of [this.bodies, this.shades]) {
			mesh.geometry.dispose();
			mesh.material.dispose();
			mesh.customDepthMaterial?.dispose();
		}
		this.rows.dispose();
	}
}
