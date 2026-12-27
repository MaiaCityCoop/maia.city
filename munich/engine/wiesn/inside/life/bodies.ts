// Guests close enough to be bodies: the city's own models and clothes in one draw call, posed by
// the hall's movements and lit by its lamps. Merry ones have red cheeks, open mouths, slow lids.
import type { IUniform, MeshStandardMaterial } from 'three';
import { also } from '../../../lake/seehaus/skins';
import { ChunkMesh } from '../../../people/chunks';
import { Near, type Outfits, wear } from '../../../people/near';
import type { People } from '../../../people/table';
import { inTracht } from '../../crowd/tracht.glsl';
import { type HallLight, inHall } from '../hall/light';
import type { Chest } from './chest';
import { CROWD_SHADE, FLUSHED } from './far';
import { afterHall } from './glasses';
import { inside } from './person.glsl';
import type { Soul } from './who';

/** Chunks of 32 triangles there is room for. */
export const ROOM = 14000;

/** What of the city's faces was no longer found when moods were painted into them: a face then stays
 * sober, and gates/wiesn-life.test.ts says so. */
export const missed = new Set<string>();
function swap(text: string, from: string, to: string): string {
	if (!text.includes(from)) missed.add(from);
	return text.replace(from, () => to);
}
/**
 * What beer, singing and laughing do to a face: the city's own faces ask for it (moodOf in
 * look/face.glsl.ts); lids and lips themselves move with the hall's poses (person.glsl.ts).
 */
function merryFace(text: string): string {
	const own = swap(
		text,
		'void main() {',
		'varying vec4 vMood;\nvarying float vLow;\nvoid main() {'
	);
	return swap(
		own,
		'vec4 moodOf() { return vec4(0.0); }',
		'varying vec4 vMoodFace;\nvec4 moodOf() { return vMoodFace; }'
	).replace('varying vec4 vMood;\n', '');
}
const MOOD = /* glsl */ `
	vLow = placeNow.y - p.at.y;
	vMoodFace = vec4(0.0);
	if (int(b.y) % 32 == 2) {
		vec4 says = saysOf(p);
		float merry = row(id, 1).x < 0.0 ? 0.0 : uMerry * (0.55 + 0.45 * fract(p.looks.x * 17.0));
		vMoodFace = vec4(says.z, max(says.w, 0.26 * merry), merry, clamp(0.35 + 0.75 * merry + says.z * 0.4, 0.0, 1.25));
	}
`;

const SKIN_IN_HERE = 'diffuseColor.rgb = paintHere < 0.9 ? flushed(cloth) : cloth;';

/** The city's skin for people, moved into a hall. */
function housed(m: MeshStandardMaterial, light: HallLight): MeshStandardMaterial {
	inTracht(m);
	also(m, 'housed', (shader) => {
		// It does not rain in here.
		shader.uniforms.uWet = shader.uniforms.uSnow = { value: 0 };
		let own = inside(shader.vertexShader);
		own = swap(own, 'void main() {', 'varying vec4 vMoodFace;\nvarying float vLow;\nvoid main() {');
		own = swap(
			own,
			'normalNow = facing(turned, p.heading);',
			`normalNow = facing(turned, p.heading);${MOOD}`
		);
		shader.vertexShader = own;
		shader.fragmentShader = merryFace(shader.fragmentShader)
			.replace('void main() {', () => `${FLUSHED}\nvoid main() {`)
			.replace('diffuseColor.rgb = cloth;', () => SKIN_IN_HERE);
	});
	inHall(m, light);
	return afterHall(m, 'crowd shade', CROWD_SHADE);
}

export class Bodies {
	readonly mesh: ChunkMesh;

	constructor(
		private readonly outfits: Outfits,
		private readonly chest: Chest,
		uniforms: Record<string, IUniform>,
		light: HallLight
	) {
		// The city's class makes the material; who is near is chosen here (index.ts).
		const city = new Near({} as People, chest.library, outfits, uniforms, 0);
		this.mesh = new ChunkMesh(housed(city.bodies.material as MeshStandardMaterial, light), ROOM);
	}
	/** Writes down what everybody wears, some hundreds at a time. */
	static *outfits(souls: readonly Soul[], { wardrobe }: Chest): Generator<void, Outfits> {
		const all = wear([], souls.length, wardrobe);
		const { first, pieces } = all;
		let at = 0;
		for (const [i, { look }] of souls.entries()) {
			first[i] = at;
			for (const name of look.pieces) pieces[at++] = wardrobe.worn(look, name);
			if (i % 800 === 799) yield;
		}
		first[souls.length] = at;
		return all;
	}
	/** `less` 0 within arm's reach, 1 fine, 2 plain, 3 a handful of triangles. */
	put(i: number, less: 0 | 1 | 2 | 3): void {
		const { first, pieces, closest } = this.outfits;
		const all = this.chest.library.pieces;
		for (let k = first[i]!; k < first[i + 1]!; k++) {
			const piece = pieces[k]!;
			this.mesh.put(i, all[less ? piece + less - 1 : closest[piece] || piece]!);
		}
	}
	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
	}
}
