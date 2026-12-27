// A mesh made of chunks of the library: one draw call, however many different models it shows. The
// list of what is drawn is written anew when the view changes, into memory that is there already.
import {
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	type Material,
	Mesh,
	type OrthographicCamera
} from 'three';
import { CORNERS, type Piece } from './library';

export class ChunkMesh extends Mesh<InstancedBufferGeometry, Material> {
	private readonly list: Uint32Array;
	private readonly attribute: InstancedBufferAttribute;
	private readonly range = { start: 0, count: 0 };
	/** Chunks in the list right now. */
	used = 0;
	/** Chunks that did not fit; a gate looks at it. */
	lost = 0;

	constructor(material: Material, room: number) {
		const geometry = new InstancedBufferGeometry();
		const list = new Uint32Array(room * 2);
		const attribute = new InstancedBufferAttribute(list, 2);
		attribute.setUsage(35048);
		geometry.setAttribute('aWhat', attribute);
		geometry.setDrawRange(0, CORNERS);
		geometry.instanceCount = 0;
		super(geometry, material);
		this.list = list;
		this.attribute = attribute;
		this.frustumCulled = false;
		this.matrixAutoUpdate = false;
	}

	begin(): void {
		this.used = 0;
		this.lost = 0;
	}

	/** Draws a piece for a thing or person of this number. */
	put(who: number, piece: Piece): void {
		if ((this.used + piece.chunks) * 2 > this.list.length) {
			this.lost += piece.chunks;
			return;
		}
		for (let i = 0; i < piece.chunks; i++) {
			this.list[this.used * 2] = who;
			this.list[this.used * 2 + 1] = piece.first + i;
			this.used++;
		}
	}

	end(): void {
		this.geometry.instanceCount = this.used;
		this.visible = this.used > 0;
		if (!this.used) return;
		this.range.start = 0;
		this.range.count = this.used * 2;
		this.attribute.updateRanges.length = 0;
		this.attribute.updateRanges.push(this.range);
		this.attribute.needsUpdate = true;
	}

	/** Makes this mesh a shadow only: it has its own, shorter list of plainer models. */
	castOnly(shadow: Material, widest: number): this {
		this.castShadow = true;
		this.customDepthMaterial = shadow;
		this.onBeforeRender = () => {
			this.geometry.instanceCount = 0;
		};
		this.onBeforeShadow = (_r, _o, _c, view) => {
			const wide = (view as OrthographicCamera).right > widest;
			this.geometry.instanceCount = wide ? 0 : this.used;
		};
		return this;
	}
}

/** The corner a chunk's vertex stands for. */
export const CHUNK_HEAD = /* glsl */ `
in uvec2 aWhat;
int cornerNow() { return int(aWhat.y) * ${CORNERS} + gl_VertexID; }
`;
