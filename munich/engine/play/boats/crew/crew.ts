// Everyone at the hire and on the lake, in one draw call and one more for their shadows. A person
// is a row of numbers: fifteen bones, the boat they sit in, their colours.
import { BufferAttribute, DoubleSide, type Matrix4, MeshStandardMaterial, Object3D } from 'three';
import type { Season } from '../../../../film/types';
import { CHUNK_HEAD, ChunkMesh } from '../../../people/chunks';
import { someone } from '../../../people/crowd';
import { graft, type Graft, shadowOf } from '../../../people/graft';
import { CORNERS, Library, READ_LIBRARY, table } from '../../../people/library';
import { armsOf } from '../../../people/models/body';
import { chance } from '../../../people/random';
import { type Look, lookOf, Wardrobe } from '../../../people/wardrobe';
import { weathered } from '../../../surface';
import { newSitting, settle, type Sitting } from './body';
import { fists, sleevesOf } from './fists';
import { AT, COLOUR, HEAD, LIGHT, NORMAL, PAINTED, PLACE, ROUGH, SKIN, WIDTH } from './skin';

export type Someone = {
	seed: number;
	child?: boolean;
	hat?: boolean;
};
type Worn = { near: number[]; far: number[]; head: boolean[]; shade: number[] };

const CUTS = ['long', 'thick', 'short'] as const;

export class Crew {
	readonly object = new Object3D();
	readonly sitting: Sitting = newSitting();
	private readonly library = new Library();
	private readonly wardrobe = new Wardrobe(this.library);
	private readonly fists: number;
	private readonly bare = new Map<string, number>();
	private readonly bodies: ChunkMesh;
	private readonly shades: ChunkMesh;
	private readonly worn: Worn[] = [];
	private readonly looks: Look[] = [];
	private readonly rows;
	private readonly data: Float32Array;
	private season?: Season;

	constructor(private readonly people: readonly Someone[]) {
		this.fists = this.library.add(fists());
		for (const cut of CUTS) this.bare.set(cut, this.library.add(sleevesOf(armsOf(cut, true))));
		this.data = new Float32Array(WIDTH * people.length * 4);
		this.rows = table(this.data, WIDTH, people.length);
		const g: Graft = {
			name: 'crew',
			uniforms: { uCrew: { value: this.rows }, uLibrary: { value: this.library.texture() } },
			head: `${CHUNK_HEAD}\n${READ_LIBRARY}\n${HEAD}`,
			body: PLACE + PAINTED,
			normal: NORMAL
		};
		const material = graft(
			weathered(new MeshStandardMaterial({ side: DoubleSide }), {
				...{ soak: 0.3, film: 0.6, snow: false, head: SKIN, colour: COLOUR, rough: ROUGH }
			}),
			g
		);
		const before = material.onBeforeCompile;
		material.onBeforeCompile = (shader, renderer) => {
			before.call(material, shader, renderer);
			shader.fragmentShader = shader.fragmentShader.replace(
				'#include <aomap_fragment>',
				`#include <aomap_fragment>\n${LIGHT}`
			);
		};
		this.bodies = new ChunkMesh(material, 6000);
		this.bodies.receiveShadow = true;
		this.bodies.renderOrder = -2;
		this.bodies.name = 'crew';
		// Whoever throws the shadow is a little thinner than the picture, or skin speckles itself.
		const thin = shadowOf({
			...g,
			name: 'crew thin',
			body: `${g.body}\nplaceNow -= normalNow * 0.006;`
		});
		this.shades = new ChunkMesh(material, 3000).castOnly(thin, 90);
		// three shades a mesh flat, facet by facet, when its geometry brings no normals; ours come
		// out of the library, so an empty list stands in for them.
		const none = new BufferAttribute(new Float32Array(CORNERS * 3), 3);
		this.bodies.geometry.setAttribute('normal', none);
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
			const seated = someone(p.seed, { kind: p.child ? 'child' : 'adult', seated: true });
			const look = lookOf(seated, season);
			if (p.hat) look.pieces = look.pieces.map((n) => (n.startsWith('hair-') ? 'hair-sunhat' : n));
			this.looks[i] = look;
			this.worn[i] = this.outfit(look);
			const row = (i * WIDTH + AT.colours) * 4;
			this.data.set(look.colours, row);
			this.data.set([chance(p.seed, 7), 1, 0, 0], (i * WIDTH + AT.more) * 4);
		});
	}

	private outfit(look: Look): Worn {
		const names = look.pieces;
		const near = names.map((n) => this.bare.get(n) ?? this.wardrobe.id(n));
		near.push(this.fists);
		const head = [...names.map((n) => /^(head|hair-)/.test(n)), false];
		// Near by the arms on the oars throw the shadow, not the plain arms of the far model.
		const shade = names.map((n) => this.bare.get(n) ?? this.wardrobe.id(n) + 1);
		return {
			near,
			far: names.map((n) => this.wardrobe.id(n)),
			head,
			shade: [...shade, this.fists]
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
		const { near, far: plain, head, shade } = this.worn[i]!;
		const { pieces } = this.library;
		if (far < 11) {
			for (let k = 0; k < near.length; k++)
				if (!headless || !head[k]) this.bodies.put(i, pieces[near[k]!]!);
		} else {
			const less = far < 26 ? 1 : 2;
			for (let k = 0; k < plain.length; k++) this.bodies.put(i, pieces[plain[k]! + less]!);
		}
		if (far < 11) for (let k = 0; k < shade.length; k++) this.shades.put(i, pieces[shade[k]!]!);
		else if (far < 45)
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
