// Everybody at the wave in one draw call and one more for their shadows. Bodies lie side by side in
// one store of points; every frame says for each who is seen and how fine, and where the bones are.
import {
	BackSide,
	BufferAttribute,
	BufferGeometry,
	DoubleSide,
	type Material,
	Mesh,
	MeshStandardMaterial,
	Object3D,
	type OrthographicCamera
} from 'three';
import { graft, type Graft, shadowOf } from '../../../people/graft';
import { table } from '../../../people/library';
import { settle } from '../../../render/once';
import { weathered } from '../../../surface';
import { type Bones, COUNT, FLOATS } from '../body/skeleton';
import { Closer, type Grows } from './closer';
import { BODY, COLOUR, GLOW, HEAD, LIGHT, NORMAL, PASS, ROUGH, SKIN, WIDTH } from './shader';
import { type Model, type Store, stored } from './store';

export type { Model } from './store';
/** Where a whole figure stands: axes in columns, then its place, times its size. */
export type Stage = Float64Array;

const dress = (g: Graft) => {
	const material = graft(
		// Seen from both sides: past a bent neck one looks into the collar.
		weathered(new MeshStandardMaterial({ side: DoubleSide, shadowSide: BackSide }), {
			...{
				soak: 0.25,
				film: 0.4,
				snow: false,
				head: SKIN,
				colour: COLOUR,
				rough: ROUGH,
				glow: GLOW
			}
		}),
		{ ...g, body: g.body + PASS, normal: NORMAL }
	);
	const before = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		before.call(material, shader, renderer);
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <aomap_fragment>',
			`#include <aomap_fragment>\n${LIGHT}`
		);
	};
	return material;
};

/** Outside the picture, but its shadow may fall into it. */
export const UNSEEN = 3;
/** Drawn with every finger, but by a shape of its own (closer.ts). */
const CLOSE = 4;

/** The points of a store as the shader asks for them. */
function shapeOf({ place, normal, bones, shares, rest }: Omit<Store, 'figures'>): BufferGeometry {
	const geometry = new BufferGeometry();
	geometry.setAttribute('aPlace', new BufferAttribute(place, 4));
	geometry.setAttribute('aNormal', new BufferAttribute(normal, 4, true));
	geometry.setAttribute('aBones', new BufferAttribute(bones, 4));
	geometry.setAttribute('aShares', new BufferAttribute(shares, 4));
	geometry.setAttribute('aRest', new BufferAttribute(rest, 4));
	// three shades flat what brings no normals under this name; ours are read as aNormal.
	geometry.setAttribute('normal', geometry.attributes.aNormal!);
	return geometry;
}

export class Figures {
	readonly object = new Object3D();
	/** Triangles in the picture right now, and in the shadows. */
	seen = 0;
	shaded = 0;
	private readonly bodies: Mesh<BufferGeometry, Material>;
	private readonly shades: Mesh<BufferGeometry, Material>;
	private readonly rows;
	private readonly data: Float32Array;
	private readonly want: Int8Array;
	private readonly have: Int8Array;
	private readonly figures: Store['figures'];
	/** Where the store came without the finest models: those of whoever is near. */
	private readonly closer?: Closer;

	/** `fine` is how many are ever drawn as the finest model at once, if whoever shows them keeps to
	 * that (`thin`): then the lists of triangles have room for no more. `grows` brings the finest of a
	 * figure whose store lacks it. */
	constructor(models: readonly Model[] | Store, fine = Number.POSITIVE_INFINITY, grows?: Grows) {
		const { figures, ...points } = 'place' in models ? models : stored(models);
		this.figures = figures;
		const n = figures.length;
		this.data = new Float32Array(WIDTH * n * 4);
		this.rows = table(this.data, WIDTH, n);
		this.want = new Int8Array(n).fill(-1);
		this.have = new Int8Array(n).fill(-2);
		const g: Graft = {
			...{ name: 'surf', uniforms: { uPeople: { value: this.rows } }, head: HEAD, body: BODY }
		};
		// The finest few of these and all others one step plainer: more is never in a list.
		const room = (model: number) => {
			const more = figures.map(({ lists }) => lists[model]!.length - lists[model + 1]!.length);
			more.sort((a, b) => b - a);
			const plain = figures.reduce((sum, { lists }) => sum + lists[model + 1]!.length, 0);
			return more.slice(0, Math.min(fine, n)).reduce((sum, v) => sum + v, plain);
		};
		const store = shapeOf(points);
		this.bodies = this.mesh(store, room(0), dress(g));
		this.bodies.receiveShadow = true;
		this.bodies.name = 'surfers';
		this.shades = this.mesh(store, room(1), this.bodies.material);
		this.castOnly(shadowOf(g));
		this.object.add(this.bodies, this.shades);
		if (grows) {
			const close = (one: Store) =>
				shapeOf(one).setIndex(new BufferAttribute(one.figures[0]!.lists[0]!, 1));
			this.closer = new Closer(grows, close, this.bodies.material, fine);
			this.object.add(this.closer.object);
		}
		// The store never changes: once it is on the card the page need not keep it as well.
		settle(this.object);
	}

	private mesh(store: BufferGeometry, room: number, material: Material) {
		const geometry = new BufferGeometry();
		for (const [name, points] of Object.entries(store.attributes))
			geometry.setAttribute(name, points);
		geometry.setIndex(new BufferAttribute(new Uint32Array(room), 1));
		geometry.index!.setUsage(35048);
		geometry.setDrawRange(0, 0);
		const mesh = new Mesh(geometry, material);
		mesh.frustumCulled = false;
		mesh.matrixAutoUpdate = false;
		return mesh;
	}

	/** The second mesh is only for shadow maps, and only for the near ones. */
	private castOnly(shadow: Material): void {
		const { shades } = this;
		shades.castShadow = true;
		shades.customDepthMaterial = shadow;
		shades.onBeforeRender = () => shades.geometry.setDrawRange(0, 0);
		shades.onBeforeShadow = (_r, _o, _c, view) => {
			const wide = (view as OrthographicCamera).right > 90;
			shades.geometry.setDrawRange(0, wide ? 0 : this.shaded * 3);
		};
	}

	/** Writes one texel of a figure's row: a colour (0xrrggbb) or three numbers, and a fourth. */
	set(row: number, at: number, colour: number | readonly number[], more: number): void {
		const o = (row * WIDTH + at) * 4;
		for (let i = 0; i < 3; i++)
			this.data[o + i] =
				typeof colour === 'number' ? (((colour >> (16 - i * 8)) & 255) / 255) ** 2.2 : colour[i]!;
		this.data[o + 3] = more;
	}

	/** Shows a figure as fine as told, 0 to 2, or only its shadow; -1 hides it. */
	show(row: number, model: number): void {
		this.want[row] = model;
	}

	/** Bones of a figure in its own frame, put on its stage. */
	pose(row: number, now: Bones, stage: Stage): void {
		const { data } = this;
		const { bind } = this.figures[row]!;
		const start = row * WIDTH * 4;
		for (let b = 0; b < COUNT; b++) {
			const o = b * FLOATS;
			// Out of the pose it was grown in, into the one of now.
			for (let c = 0; c < 3; c++)
				for (let r = 0; r < 3; r++)
					turn[c * 3 + r] =
						now[o + r]! * bind[o + c]! +
						now[o + 3 + r]! * bind[o + 3 + c]! +
						now[o + 6 + r]! * bind[o + 6 + c]!;
			for (let r = 0; r < 3; r++)
				turn[9 + r] =
					now[o + 9 + r]! -
					turn[r]! * bind[o + 9]! -
					turn[3 + r]! * bind[o + 10]! -
					turn[6 + r]! * bind[o + 11]!;
			const to = start + o;
			for (let r = 0; r < 3; r++) {
				for (let c = 0; c < 4; c++)
					data[to + r * 4 + c] =
						stage[r]! * turn[c * 3]! +
						stage[3 + r]! * turn[c * 3 + 1]! +
						stage[6 + r]! * turn[c * 3 + 2]!;
				data[to + r * 4 + 3]! += stage[9 + r]!;
			}
		}
	}

	/** Only so many are drawn with every finger, the nearest; the others get the next model. */
	thin(eye: { x: number; y: number; z: number }, most: number, except: number): void {
		const { data, want } = this;
		for (let i = 0; i < want.length; i++) if (want[i] === 0 && i !== except) want[i] = 9;
		for (let k = 0; k < most; k++) {
			let [best, least] = [-1, 1e9];
			for (let i = 0; i < want.length; i++) {
				if (want[i] !== 9) continue;
				const o = i * WIDTH * 4;
				const far = Math.hypot(data[o + 3]! - eye.x, data[o + 7]! - eye.y, data[o + 11]! - eye.z);
				if (far < least) [best, least] = [i, far];
			}
			if (best >= 0) want[best] = 0;
		}
		for (let i = 0; i < want.length; i++) if (want[i] === 9) want[i] = 1;
	}

	/** After everybody is posed: a new list only when somebody came, went, or came nearer. */
	done(): void {
		this.rows.needsUpdate = true;
		const { closer, want, have } = this;
		if (closer) this.lookCloser(closer);
		if (want.every((v, i) => v === have[i])) return;
		have.set(want);
		this.seen = this.write(this.bodies, (model) => (model < UNSEEN ? model : -1));
		// Shadows of all but the nearest are plain.
		this.shaded = this.write(this.shades, (model) => (model % CLOSE ? 2 : 1));
	}
	private lookCloser(closer: Closer): void {
		const { want, figures } = this;
		const near = [...want.keys()].filter((i) => want[i] === 0 && figures[i]!.pared);
		closer.shows(near);
		for (const i of near) if (closer.has(i)) want[i] = CLOSE;
	}
	private write(mesh: Mesh<BufferGeometry, Material>, as: (model: number) => number): number {
		const index = mesh.geometry.index!;
		const list = index.array as Uint32Array;
		let at = 0;
		for (let i = 0; i < this.want.length; i++) {
			const model = this.want[i]!;
			if (model < 0) continue;
			const which = as(model);
			if (which < 0) continue;
			const { lists, start } = this.figures[i]!;
			const corners = lists[which]!;
			for (let k = 0; k < corners.length; k++) list[at++] = corners[k]! + start;
		}
		index.clearUpdateRanges();
		index.addUpdateRange(0, at);
		index.needsUpdate = true;
		mesh.geometry.setDrawRange(0, at);
		return at / 3;
	}

	get count(): number {
		return this.figures.length;
	}

	dispose(): void {
		this.closer?.dispose();
		for (const mesh of [this.bodies, this.shades]) {
			mesh.geometry.dispose();
			mesh.material.dispose();
			mesh.customDepthMaterial?.dispose();
		}
		this.rows.dispose();
	}
}
const turn = new Float64Array(12);
