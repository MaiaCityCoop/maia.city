// Draws the sun's four shadow maps into one texture, as far as the plan asks for them, and finds in
// each what stands nearest to the sun, so an edge can be as soft as its height over the ground.
import {
	DepthFormat,
	DepthTexture,
	DirectionalLight,
	LessEqualCompare,
	LinearFilter,
	NearestFilter,
	type Object3D,
	RedFormat,
	type Scene,
	UnsignedByteType,
	UnsignedShortType,
	Vector3,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import type { Frame } from '../part';
import { carry } from './carry';
import { type Cast, Caster, type Casting } from './casting';
import { shown } from './heights';
import { CASCADES } from './cascades';
import { Plan } from './plan';
import { exact, paint, picture, step } from './quad';
import type { Level } from './quality';
import { COARSE, sunlight } from './sunlight';

/** Parts too small to throw a shadow a far map could hold. */
const SMALL: readonly string[][] = [[], [], ['people'], ['people', 'traffic']];
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const nearestOf = () =>
	step(
		/* glsl */ `
		uniform highp sampler2D tMap;
		void main() {
			ivec2 at = ivec2(gl_FragCoord.xy) * ${COARSE};
			float nearest = 1.0;
			for (int y = 0; y < ${COARSE}; y++)
				for (int x = 0; x < ${COARSE}; x++)
					nearest = min(nearest, texelFetch(tMap, at + ivec2(x, y), 0).r);
			gl_FragColor = vec4(nearest);
		}`,
		{ tMap: { value: null } }
	);

export class SunShadows {
	private readonly plan = new Plan();
	private readonly towards = new Vector3();
	private caster?: Caster;
	private readonly blockers: WebGLRenderTarget;
	private readonly nearest = nearestOf();
	private readonly all: Cast[] = [];
	private readonly now: Cast[] = [];

	constructor(
		private readonly renderer: WebGLRenderer,
		private readonly scene: Scene,
		private readonly casting: Casting
	) {
		this.blockers = picture({
			format: RedFormat,
			type: exact(renderer),
			minFilter: NearestFilter,
			magFilter: NearestFilter
		});
		sunlight.tBlockers.value = this.blockers.texture;
	}

	/** Chooses and draws this frame's maps. The scene's and the camera's matrices are up to date. */
	update(frame: Frame, asked: Level): void {
		const light = this.light();
		if (!light) return;
		const level = asked.tile > carry.shade ? { ...asked, tile: carry.shade } : asked;
		this.resize(level);
		sunlight.uSunSearch.value = level.search;
		sunlight.uSunTaps.value = level.taps;
		// Through thin cloud the sun is a wide, soft lamp.
		sunlight.uSunWide.value = 0.011 + 0.03 * frame.air.cover ** 2;
		const { plan, towards } = this;
		towards.copy(light.position).sub(light.target.position).normalize();
		if (light.intensity <= 0) return;
		// A sun just under the horizon still reaches the highest walls, and nothing else.
		towards.y = Math.max(towards.y, 0.012);
		// A part that comes or goes, and trees in the dress of another season, change every map.
		const change = shown(this.scene) * 4 + SEASONS.indexOf(frame.air.season);
		plan.maps = level.maps;
		// A map that is not drawn holds no place at all.
		for (let i = level.maps; i < CASCADES; i++) sunlight.uCascade.value[i]!.multiplyScalar(0);
		plan.update(frame.camera, frame.above, frame.dt, towards, level.tile, change);
		const { left, up, dir } = plan.sun;
		sunlight.uSunFrame.value.set(
			...[left.x, left.y, left.z],
			...[up.x, up.y, up.z],
			...[dir.x, dir.y, dir.z]
		);
		if (plan.due.length) this.draw(frame, level);
	}

	private light(): DirectionalLight | undefined {
		if (this.caster) return this.caster.light;
		const sun = this.scene.children.find(
			(o): o is DirectionalLight => o instanceof DirectionalLight && o.castShadow
		);
		if (!sun) return;
		this.casting.mine = sun;
		const caster = new Caster(2, sun);
		this.caster = caster;
		this.plan.cascades.forEach((cascade, i) => {
			const ready = (list: Object3D[]) => {
				caster.select(cascade, i & 1, i >> 1);
				for (const child of this.scene.children)
					if (child.visible && !SMALL[i]!.includes(child.name)) list.push(child);
			};
			this.all.push({ caster, ready });
		});
		return sun;
	}

	private resize({ tile }: Level): void {
		const { shadow } = this.caster!.light;
		if (shadow.map?.width === tile * 2) return;
		shadow.mapSize.set(tile, tile);
		shadow.map?.dispose();
		const size = tile * 2;
		const depth = new DepthTexture(size, size, UnsignedShortType);
		depth.format = DepthFormat;
		depth.compareFunction = LessEqualCompare;
		depth.minFilter = depth.magFilter = LinearFilter;
		shadow.map = new WebGLRenderTarget(size, size, {
			format: RedFormat,
			type: UnsignedByteType,
			minFilter: NearestFilter,
			magFilter: NearestFilter,
			depthTexture: depth
		});
		this.blockers.setSize(size / COARSE, size / COARSE);
		this.blockers.scissorTest = true;
		this.plan.forget();
	}

	private draw({ camera }: Frame, { tile }: Level): void {
		this.now.length = 0;
		for (const i of this.plan.due) {
			const c = this.plan.cascades[i]!;
			sunlight.uCascade.value[i]!.copy(c.matrix);
			sunlight.uCascadeSize.value[i]!.set(c.texel, c.deep, tile, 0);
			this.now.push(this.all[i]!);
		}
		this.renderer.setRenderTarget(this.blockers);
		this.casting.draw(this.now, camera);
		this.findBlockers(tile / COARSE);
	}

	private findBlockers(size: number): void {
		const { blockers, renderer } = this;
		this.nearest.uniforms.tMap!.value = this.caster!.light.shadow.map!.depthTexture;
		this.compare(false);
		for (const i of this.plan.due) {
			blockers.viewport.set((i & 1) * size, (i >> 1) * size, size, size);
			blockers.scissor.copy(blockers.viewport);
			paint(renderer, this.nearest, blockers);
		}
		this.compare(true);
	}

	/** The materials ask the map "nearer than this?"; the search above needs the depth itself. */
	private compare(on: boolean): void {
		const { renderer } = this;
		const gl = renderer.getContext() as WebGL2RenderingContext;
		const { __webglTexture: texture } = renderer.properties.get(
			this.caster!.light.shadow.map!.depthTexture
		) as { __webglTexture: WebGLTexture };
		const filter = on ? gl.LINEAR : gl.NEAREST;
		const mode = on ? gl.COMPARE_REF_TO_TEXTURE : gl.NONE;
		renderer.state.bindTexture(gl.TEXTURE_2D, texture);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, mode);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
	}

	dispose(): void {
		this.caster?.light.shadow.dispose();
		this.blockers.dispose();
		this.nearest.dispose();
	}
}
