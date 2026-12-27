// The light that falls out of a train's windows at night: a warm strip on the ballast along both
// its sides, brighter under every pane, gone after a few metres.
import {
	AddEquation,
	BufferAttribute,
	BufferGeometry,
	CustomBlending,
	DynamicDrawUsage,
	InstancedMesh,
	type Matrix4,
	OneFactor,
	ShaderMaterial
} from 'three';

/** Metres from the middle of the track at which the strip begins and ends, over the rails' top. */
const [NEAR, FAR, HIGH] = [1.35, 6.2, -0.1];
const HALF = 8.4;

function strips(): BufferGeometry {
	const at: number[] = [];
	const index: number[] = [];
	for (const s of [-1, 1]) {
		const first = at.length / 3;
		for (const x of [NEAR, 2.4, FAR]) for (const z of [-HALF, HALF]) at.push(s * x, HIGH, z);
		for (const k of [0, 2]) {
			const [a, b, c, d] = [first + k, first + k + 1, first + k + 3, first + k + 2];
			index.push(a, b, c, a, c, d);
		}
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
	g.setIndex(index);
	return g;
}

export class Spill {
	readonly mesh: InstancedMesh<BufferGeometry, ShaderMaterial>;
	private count = 0;

	constructor(
		private readonly most: number,
		private readonly lamps: { value: number }
	) {
		const material = new ShaderMaterial({
			uniforms: { uLamps: lamps },
			vertexShader: /* glsl */ `
			varying vec2 vOut;
			void main() {
				vOut = vec2(abs(position.x), position.z);
				gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0);
			}`,
			fragmentShader: /* glsl */ `
			uniform float uLamps;
			varying vec2 vOut;
			void main() {
				// A pane every two metres and a half; farther out their lights run into one.
				float out_ = (vOut.x - ${NEAR.toFixed(2)}) / ${(FAR - NEAR).toFixed(2)};
				float panes = 0.5 + 0.5 * cos(vOut.y * 2.6);
				float fall = smoothstep(0.0, 0.1, out_) * pow(1.0 - clamp(out_, 0.0, 1.0), 1.6);
				float ends = smoothstep(${HALF.toFixed(1)}, ${(HALF - 1.6).toFixed(1)}, abs(vOut.y));
				vec3 light = vec3(1.0, 0.72, 0.44) * mix(0.55 + 0.45 * panes, 0.75, out_) * fall * ends;
				gl_FragColor = vec4(light * uLamps * 0.055, 0.0);
			}`,
			...{ transparent: true, depthWrite: false, side: 2, toneMapped: false },
			...{ blending: CustomBlending, blendEquation: AddEquation },
			...{ blendSrc: OneFactor, blendDst: OneFactor }
		});
		this.mesh = new InstancedMesh(strips(), material, most);
		this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
		this.mesh.frustumCulled = false;
		this.mesh.matrixAutoUpdate = false;
		this.mesh.name = 'light from the trains';
		this.mesh.count = 0;
	}

	put(m: Matrix4): void {
		if (this.lamps.value < 0.02 || this.count >= this.most) return;
		m.toArray(this.mesh.instanceMatrix.array, this.count++ * 16);
	}

	send(): void {
		this.mesh.count = this.count;
		this.mesh.visible = this.count > 0;
		if (this.count) this.mesh.instanceMatrix.needsUpdate = true;
		this.count = 0;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
		this.mesh.dispose();
	}
}
