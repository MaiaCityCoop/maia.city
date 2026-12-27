// All models of all birds in one table, and the two draw calls that show every bird at the lake:
// one for the picture, one for the shadows. A bird is a run of chunks of the table and one row of
// bones; the chunks are people/chunks.ts', the table is ours because feathers need a picture.
import { type DataTexture, DoubleSide, Group, type IUniform, MeshStandardMaterial } from 'three';
import { once } from '../../../render/once';
import { weathered } from '../../../surface';
import { CHUNK_HEAD, ChunkMesh } from '../../../people/chunks';
import { graft, shadowOf } from '../../../people/graft';
import { type Piece, table } from '../../../people/library';
import { BIRD_BODY, BIRD_HEAD, BIRD_NORMAL, FEATHER, FEATHER_COLOUR, FEATHER_ROUGH } from './glsl';
import { type Frameset, framesOf, type Kind } from './kinds';
import { type Fine, FINENESS, modelOf } from './model';
import { type Pose, POSED, solve, type Spot } from './skeleton';
import { BirdTable } from './table';

/** Birds with bones of their own in one frame. The rest are too far to be missed. */
export const ROOM = 224;
const ROW = POSED / 4;

const made = new WeakMap<Kind, Partial<Record<Fine, ReturnType<typeof modelOf>>>>();
/** A model that may have been made while somebody was still on the way to the lake. */
export function modelled(kind: Kind, fine: Fine): ReturnType<typeof modelOf> {
	if (!made.has(kind)) made.set(kind, {});
	return (made.get(kind)![fine] ??= modelOf(kind, fine));
}

export class Aviary {
	readonly object = new Group();
	readonly drawn: ChunkMesh;
	readonly shadows: ChunkMesh;
	readonly triangles: Record<string, number[]> = {};
	private readonly pieces: Piece[][] = [];
	private readonly sets: Frameset[];
	private readonly bones = new Float32Array(ROOM * POSED);
	private readonly bonesOut: DataTexture;
	private readonly models: DataTexture;
	/** Birds in this frame's list. */
	count = 0;

	constructor(
		readonly kinds: readonly Kind[],
		plumage: IUniform
	) {
		this.sets = kinds.map((k) => framesOf(k.shape));
		const corners = this.fill();
		this.models = once(corners.texture());
		this.bonesOut = table(this.bones, ROW, ROOM);
		const uniforms: Record<string, IUniform> = {
			uBirds: { value: this.models },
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

	private fill(): BirdTable {
		const all = new BirdTable();
		for (const kind of this.kinds) {
			const models = FINENESS.map((f) => modelled(kind, f));
			made.delete(kind);
			this.triangles[kind.name] = models.map((m) => m.triangles);
			this.pieces.push(models.map((m) => ({ ...all.add(m.data), triangles: m.triangles })));
		}
		return all;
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
