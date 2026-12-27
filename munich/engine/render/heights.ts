// The city as a map of heights, drawn once from straight above. With it every point can tell how
// much of the sky the houses around it hide, near or far, on screen or not: that is what makes
// streets and courtyards deep. Drawn anew only when parts of the city appear or go.
import {
	type Camera,
	DepthFormat,
	DepthTexture,
	InstancedBufferGeometry,
	HalfFloatType,
	InstancedMesh,
	LinearFilter,
	LinearMipmapLinearFilter,
	Mesh,
	NearestFilter,
	type Object3D,
	RedFormat,
	type Scene,
	Sphere,
	UnsignedByteType,
	UnsignedIntType,
	UnsignedShortType,
	Vector3,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { WORLD } from '../../city/geo';
import { Cascade, sunFrame } from './cascades';
import { carry, FULL } from './carry';
import { type Cast, Caster, type Casting } from './casting';
import { paint, step } from './quad';

/** Metres from the middle of the map to its edge, and the span of heights it holds. */
const REACH = Math.max(WORLD.maxX - WORLD.minX, WORLD.maxZ - WORLD.minZ) / 2;
const LOWEST = -40;
/** The highest ground a tower stands on, near enough. */
const GROUND = 10;
/** Smaller things (a lantern, a car) hide no sky worth counting. */
const LEAST = 5;
/** Parts that move or let the sky through. */
const LOOSE = ['trees', 'traffic', 'people', 'weather'];

/** Milliseconds between two such maps on a machine with little memory. While the city grows a part
 * comes every second or two, and each time the map would ask the card for another five megabytes. */
const RARELY = 8000;

const ball = new Sphere();

/** Whether a part stands in the city, even if it is not drawn because it is far away. */
const stands = ({ visible, userData }: Object3D) => visible || !!userData.far;

/** A number that changes when a part of the city is shown or hidden, but not when one walks away. */
export function shown({ children }: Scene): number {
	let bits = 1;
	for (const child of children) bits = (bits * 2 + (stands(child) ? 1 : 0)) % 1_048_573;
	return bits;
}

export class Heights {
	/** Metres in the city's own heights, with smaller copies for wide looks. */
	readonly map = new WebGLRenderTarget(4, 4, {
		format: RedFormat,
		type: HalfFloatType,
		minFilter: LinearMipmapLinearFilter,
		magFilter: LinearFilter,
		generateMipmaps: true,
		depthBuffer: false
	});
	readonly view = new Cascade();
	private readonly caster = new Caster();
	private readonly casts: Cast[];
	private readonly read = step(
		/* glsl */ `
		uniform highp sampler2D tDepth;
		uniform vec2 uTop;
		void main() {
			gl_FragColor = vec4(uTop.x - texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r * uTop.y);
		}`,
		{ tDepth: { value: null }, uTop: { value: null } }
	);
	private readonly borrowed: Object3D[] = [];
	private drawn = -1;
	private last = Number.NEGATIVE_INFINITY;
	private grown = false;

	constructor(
		private readonly renderer: WebGLRenderer,
		private readonly scene: Scene,
		private readonly casting: Casting
	) {
		const ready = (list: Object3D[]) => {
			this.caster.select(this.view);
			this.houses(list);
		};
		this.casts = [{ caster: this.caster, ready }];
	}

	update(camera: Camera): void {
		const now = shown(this.scene);
		if (now === this.drawn) return;
		const time = performance.now();
		if (carry.side < FULL.side && time - this.last < RARELY) return;
		this.last = time;
		this.drawn = now;
		this.draw(camera);
	}

	/** To be told in every frame once the city stands: what came last is missing on the map, and waits
	 * in the page with all its corners until it is drawn. */
	stands(): void {
		if (!this.grown) this.last = Number.NEGATIVE_INFINITY;
		this.grown = true;
	}

	private houses(list: Object3D[]): void {
		for (const part of this.scene.children) {
			if (LOOSE.includes(part.name) || !stands(part)) continue;
			const { visible } = part;
			part.visible = true;
			part.traverseVisible((o) => {
				if (!(o instanceof Mesh) || o instanceof InstancedMesh) return;
				if (o.geometry instanceof InstancedBufferGeometry) return;
				if (part.name === 'map' && !o.castShadow) {
					// The ground throws no shadow, but here it is the floor all heights stand on.
					o.castShadow = true;
					this.borrowed.push(o);
					list.push(o);
					return;
				}
				if (!o.castShadow) return;
				if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
				ball.copy(o.geometry.boundingSphere!).applyMatrix4(o.matrixWorld);
				if (ball.radius > LEAST) list.push(o);
			});
			part.visible = visible;
		}
	}

	private draw(camera: Camera): void {
		const { renderer, view, map } = this;
		const side = carry.heights;
		map.setSize(side, side);
		const middle = new Vector3(
			(WORLD.minX + WORLD.maxX) / 2,
			LOWEST,
			(WORLD.minZ + WORLD.maxZ) / 2
		);
		const down = { left: new Vector3(), up: new Vector3(), dir: new Vector3() };
		view.aim(sunFrame(new Vector3(0, 1, 0), down), middle, REACH, side, GROUND);
		const { shadow } = this.caster.light;
		shadow.mapSize.set(side, side);
		// The finer kind would be thrown away a moment later, and a phone has no room even for that
		// moment. Half of it still tells every height to five centimetres.
		const deep = carry.side < FULL.side ? UnsignedShortType : UnsignedIntType;
		const depth = new DepthTexture(side, side, deep);
		depth.format = DepthFormat;
		depth.minFilter = depth.magFilter = NearestFilter;
		shadow.map = new WebGLRenderTarget(side, side, {
			format: RedFormat,
			type: UnsignedByteType,
			depthTexture: depth
		});
		renderer.setRenderTarget(map);
		this.casting.draw(this.casts, camera);
		for (const ground of this.borrowed) ground.castShadow = false;
		this.borrowed.length = 0;
		this.read.uniforms.tDepth!.value = depth;
		this.read.uniforms.uTop!.value = [view.camera.matrixWorld.elements[13]!, view.deep];
		paint(renderer, this.read, map);
		// Only its heights are kept.
		shadow.map.dispose();
		shadow.map = null;
	}

	dispose(): void {
		this.map.dispose();
		this.read.dispose();
	}
}
