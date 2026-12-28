// All models of all birds in one table, and the two draw calls that show every bird at the lake:
// one for the picture, one for the shadows. A bird is a run of chunks of the table and one row of
// bones; the chunks are people/chunks.ts', the table is ours because feathers need a picture.
import { type DataTexture, DoubleSide, Group, type IUniform, MeshStandardMaterial } from 'three';
import { once } from '../../../render/once';
import { made } from '../../../render/queue';
import { weathered } from '../../../surface';
import { CHUNK_HEAD, ChunkMesh } from '../../../people/chunks';
import { graft, shadowOf } from '../../../people/graft';
import { table } from '../../../people/library';
import { BIRD_BODY, BIRD_HEAD, BIRD_NORMAL, FEATHER, FEATHER_COLOUR, FEATHER_ROUGH } from './glsl';
import { type Frameset, framesOf, type Kind } from './kinds';
import type { Fine } from './model';
import { type Pose, POSED, solve, type Spot } from './skeleton';
import { type Stock, stocked } from './stock';

/** Birds with bones of their own in one frame. The rest are too far to be missed. */
export const ROOM = 224;
const ROW = POSED / 4;

export class Aviary {
	readonly object = new Group();
	readonly drawn: ChunkMesh;
	readonly shadows: ChunkMesh;
	readonly triangles: Stock['triangles'];
	private readonly pieces: Stock['pieces'];
	private readonly sets: Frameset[];
	private readonly bones = new Float32Array(ROOM * POSED);
	private readonly bonesOut: DataTexture;
	private readonly models: DataTexture;
	/** Birds in this frame's list. */
	count = 0;

	constructor(
		readonly kinds: readonly Kind[],
		plumage: IUniform,
		{ table: corners, pieces, triangles }: Stock = made(stocked(kinds))
	) {
		this.sets = kinds.map((k) => framesOf(k.shape));
		this.pieces = pieces;
		this.triangles = triangles;
		this.models = once(corners.texture());
		this.bonesOut = table(this.bones, ROW, ROOM);
		const uniforms: Record<string, IUniform> = {
			uBirds: { value: this.models },
			uBirdsBefore: { value: corners.before },
			uTints: { value: corners.light() },
			uBones: { value: this.bonesOut },
			uPlumage: plumage
		};
		const g = {
			...{ name: 'birds', uniforms, normal: BIRD_NORMAL },
			head: `${CHUNK_HEAD}${BIRD_HEAD}`,
			body: BIRD_BODY
		};
		const coat = graft(
			weathered(new MeshStandardMaterial({ roughness: 0.7, side: DoubleSide }), {
				...{ soak: 0.08, film: 0.45, snow: false },
				head: FEATHER,
				colour: FEATHER_COLOUR,
				rough: FEATHER_ROUGH
			}),
			g
		);
		this.drawn = new ChunkMesh(coat, 6000);
		this.drawn.receiveShadow = true;
		this.shadows = new ChunkMesh(coat, 1500).castOnly(shadowOf(g), 90);
		this.object.add(this.drawn, this.shadows);
	}

	begin(): void {
		this.count = 0;
		this.drawn.begin();
		this.shadows.begin();
	}

	/** Shows a bird in this frame. False when there is no room left. */
	put(kind: number, pose: Pose, spot: Spot, fine: Fine, shadow: boolean, seen = true): boolean {
		if (this.count >= ROOM) return false;
		solve(this.sets[kind]!, pose, spot, this.bones, this.count * POSED);
		if (seen) this.drawn.put(this.count, this.pieces[kind]![fine]!);
		if (shadow) this.shadows.put(this.count, this.pieces[kind]![Math.max(fine, 1)]!);
		this.count++;
		return true;
	}

	end(): void {
		this.drawn.end();
		this.shadows.end();
		this.bonesOut.needsUpdate = this.count > 0;
	}

	dispose(): void {
		for (const mesh of [this.drawn, this.shadows]) {
			mesh.geometry.dispose();
			mesh.material.dispose();
			mesh.customDepthMaterial?.dispose();
		}
		this.models.dispose();
		this.bonesOut.dispose();
	}
}
