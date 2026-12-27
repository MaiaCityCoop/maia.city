// Four soft shadows for everybody on the grass, one from each mast, in a single drawing: flat
// patches on the ground, stretched away from the lamps and darker at the feet. No shadow map.
import {
	CustomBlending,
	DynamicDrawUsage,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	ShaderMaterial,
	SrcColorFactor,
	Vector4,
	ZeroFactor
} from 'three';
import { MASTS } from '../plan/things';
import { flood, LAMP_HIGH } from './flood';

/** People and balls at once: two teams, their benches, three referees, the ball. */
const MOST = 72;

export class Shades {
	readonly mesh: Mesh;
	private readonly who = new Float32Array(MOST * 4 * 4);
	private readonly mast = new Float32Array(MOST * 4);
	private readonly rows: InstancedBufferAttribute;
	private readonly shape = new InstancedBufferGeometry();
	private n = 0;

	constructor() {
		this.shape.setIndex([0, 1, 3, 0, 3, 2]);
		this.rows = new InstancedBufferAttribute(this.who, 4).setUsage(DynamicDrawUsage);
		for (let i = 0; i < MOST * 4; i++) this.mast[i] = i % 4;
		this.shape.setAttribute('who', this.rows);
		this.shape.setAttribute('mast', new InstancedBufferAttribute(this.mast, 1));
		this.shape.instanceCount = 0;
		this.shape.setDrawRange(0, 6);
		this.mesh = new Mesh(this.shape, material());
		this.mesh.name = 'shadows of the masts';
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = 2;
	}

	begin(): void {
		this.n = 0;
	}

	/** Somebody at a spot: how tall and how wide, and how high the feet are over the grass. */
	stand(x: number, z: number, tall = 1.8, wide = 0.42, y = 0): void {
		if (this.n >= MOST) return;
		for (let k = 0; k < 4; k++) this.who.set([x, z, tall + y, wide], (this.n * 4 + k) * 4);
		this.n++;
	}

	end(): void {
		this.shape.instanceCount = flood.uFlood.value > 0.02 ? this.n * 4 : 0;
		this.rows.needsUpdate = true;
	}

	dispose(): void {
		this.shape.dispose();
		(this.mesh.material as ShaderMaterial).dispose();
	}
}

function material(): ShaderMaterial {
	return new ShaderMaterial({
		uniforms: {
			uFlood: flood.uFlood,
			uMast: { value: MASTS.map((m) => new Vector4(m.x, LAMP_HIGH, m.z, 0)) }
		},
		vertexShader: /* glsl */ `
			attribute vec4 who;
			attribute float mast;
			uniform vec4 uMast[4];
			varying vec2 vAt;
			varying float vLong, vWide;
			void main() {
				vec2 corner = vec2(float(gl_VertexID % 2) * 2.0 - 1.0, float(gl_VertexID / 2));
				vec3 lamp = uMast[int(mast + 0.5)].xyz;
				vec2 off = who.xy - lamp.xz;
				float far = max(length(off), 0.5);
				vec2 way = off / far;
				float longer = who.z * far / max(lamp.y - who.z, 1.0);
				vWide = who.w;
				vLong = longer;
				// Metres to the side, and along the shadow from the feet.
				vAt = vec2(corner.x * (who.w * 1.9 + 0.1), mix(-0.3, longer + 0.5, corner.y));
				vec2 at = who.xy + way * vAt.y + vec2(-way.y, way.x) * vAt.x;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(at.x, 0.03, at.y, 1.0);
			}`,
		fragmentShader: /* glsl */ `
			uniform float uFlood;
			varying vec2 vAt;
			varying float vLong, vWide;
			void main() {
				float t = clamp(vAt.y / max(vLong, 0.01), 0.0, 1.0);
				// Legs, then the shoulders, then the head: narrower at both ends, softer far out.
				float wide = vWide * mix(0.55, 1.0, smoothstep(0.1, 0.55, t)) * mix(1.0, 0.42, smoothstep(0.78, 0.95, t));
				float soft = 0.05 + 0.2 * t;
				float side = 1.0 - smoothstep(wide * 0.5 - soft * 0.4, wide * 0.5 + soft, abs(vAt.x));
				float ends = smoothstep(-0.16, 0.05, vAt.y) * (1.0 - smoothstep(vLong - 0.15, vLong + 0.28, vAt.y));
				float dark = side * ends * 0.27 * uFlood;
				gl_FragColor = vec4(vec3(1.0 - dark), 1.0);
			}`,
		blending: CustomBlending,
		blendSrc: ZeroFactor,
		blendDst: SrcColorFactor,
		depthWrite: false,
		transparent: true,
		polygonOffset: true,
		polygonOffsetFactor: -2,
		polygonOffsetUnits: -2
	});
}
