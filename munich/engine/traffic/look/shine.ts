// What a vehicle does to the light around it: the soft dark patch underneath, the beam on the road
// ahead, and the lamps themselves, which must still be seen from a tower. One call each.
import {
	CustomBlending,
	OneFactor,
	ZeroFactor,
	BufferAttribute,
	DoubleSide,
	DynamicDrawUsage,
	Group,
	InstancedBufferGeometry,
	InstancedInterleavedBuffer,
	InterleavedBufferAttribute,
	Mesh,
	MultiplyBlending,
	ShaderMaterial
} from 'three';
import { shared } from '../../surface';
import { STANDS } from '../sim/kinds';
import { LAMP } from './material';

/** Numbers per vehicle: place and lamps; direction and length; width, lamp heights and spread. */
const SIZE = 12;

const HEAD = /* glsl */ `
attribute vec4 place;
attribute vec4 way;
attribute vec4 frame;
varying vec2 vAt;
varying float vFar;
bool on(float bit) { return mod(floor(place.w / bit), 2.0) > 0.5; }
`;
const FOG = /* glsl */ `
varying vec2 vAt;
varying float vFar;
uniform float uGain, uHaze;
`;

const shade = () =>
	new ShaderMaterial({
		uniforms: { uGain: { value: 1 }, uHaze: { value: 0 } },
		vertexShader: /* glsl */ `${HEAD}
		varying vec2 vHalf;
		void main() {
			vec3 f = normalize(way.xyz), l = normalize(vec3(f.z, 0.0, -f.x));
			vHalf = vec2(frame.x, way.w) * 0.5;
			vAt = position.xy * (vHalf + 0.45);
			vec3 p = place.xyz + l * vAt.x + f * vAt.y + vec3(0.0, 0.035, 0.0);
			vFar = distance(p, cameraPosition);
			p.y += vFar * 0.0006;
			gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
			if (on(${LAMP.parked}.0) && vFar > 500.0) gl_Position = vec4(2.0);
		}`,
		fragmentShader: /* glsl */ `${FOG}
		varying vec2 vHalf;
		void main() {
			vec2 m = abs(vAt);
			// No sky gets under the body, and least of all where rubber meets the road.
			float d = length(max(m - vHalf + 0.16, 0.0));
			float under = 1.0 - smoothstep(0.0, 0.5, d);
			bool car = vHalf.x > 0.6;
			vec2 tyre = m - vec2(car ? vHalf.x - 0.13 : 0.0, vHalf.y * (car ? 0.605 : 0.6));
			float press = exp(-dot(tyre * tyre, car ? vec2(38.0, 14.0) : vec2(260.0, 30.0)));
			float dark = car ? max(under * under * 0.72, press * 0.84) : max(under * 0.16, press * 0.6);
			gl_FragColor = vec4(vec3(1.0 - dark * uGain), 1.0);
		}`,
		// The quad is spread out on the road by the shader, which turns its face down.
		side: DoubleSide,
		transparent: true,
		depthWrite: false,
		blending: MultiplyBlending,
		premultipliedAlpha: true
	});

/** Light is added to the picture. Its alpha stays as it is: the render steps after this one read
 * from it how dark a corner may become, and a lamp must not cut a square out of that. */
const LIGHT = {
	blending: CustomBlending,
	blendSrc: OneFactor,
	blendDst: OneFactor,
	blendSrcAlpha: ZeroFactor,
	blendDstAlpha: OneFactor
} as const;

const beam = () =>
	new ShaderMaterial({
		uniforms: { uGain: { value: 1 }, uHaze: { value: 0 } },
		vertexShader: /* glsl */ `${HEAD}
		varying float vEnd;
		void main() {
			vec3 f = normalize(way.xyz), l = normalize(vec3(f.z, 0.0, -f.x));
			vEnd = on(${LAMP.short}.0) ? 5.0 : 24.0;
			float ahead = (position.y * 0.5 + 0.5) * vEnd;
			vAt = vec2(position.x * 5.5, ahead);
			vec3 p = place.xyz + f * (way.w * 0.5 + ahead) + l * vAt.x + vec3(0.0, 0.05, 0.0);
			vFar = distance(p, cameraPosition);
			p.y += vFar * 0.0008;
			gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
			if (!on(${LAMP.low}.0) || vFar > 420.0) gl_Position = vec4(2.0);
		}`,
		fragmentShader: /* glsl */ `${FOG}
		varying float vEnd;
		void main() {
			float y = vAt.y;
			float light = 0.0;
			for (int i = -1; i <= 1; i += 2) {
				float x = vAt.x - float(i) * 0.65;
				float wide = 0.45 + y * 0.17;
				light += exp(-x * x / (wide * wide) * 1.1);
			}
			light *= smoothstep(0.3, 4.5, y) * exp(-y * 0.13) * smoothstep(1.0, 0.62, y / vEnd);
			light *= smoothstep(5.5, 3.0, abs(vAt.x));
			gl_FragColor = vec4(vec3(1.0, 0.9, 0.74) * light * uGain * smoothstep(420.0, 250.0, vFar), 1.0);
		}`,
		side: DoubleSide,
		transparent: true,
		depthWrite: false,
		...LIGHT
	});

const lamps = () =>
	new ShaderMaterial({
		uniforms: {
			uGain: { value: 1 },
			uHaze: { value: 0 },
			uPixel: { value: 1 },
			uTime: shared.uTime
		},
		vertexShader: /* glsl */ `${HEAD}
		varying vec3 vTint;
		uniform float uGain, uPixel, uHaze;
		void main() {
			// The third number says which lamp: 0 and 1 in front, 2 and 3 at the back.
			float which = position.z;
			bool rear = which > 1.5;
			float side = mod(which, 2.0) * 2.0 - 1.0;
			vec3 f = normalize(way.xyz), l = normalize(vec3(f.z, 0.0, -f.x));
			vec3 up = cross(f, l);
			float turn = rear ? -1.0 : 1.0;
			// Lamps lie around the corner of the body, a little behind the bumper.
			vec3 c = place.xyz + f * turn * (way.w * 0.5 - (rear ? 0.04 : 0.14)) + l * side * frame.w + up * (rear ? frame.z : frame.y);
			vec3 to = cameraPosition - c;
			vFar = length(to);
			float facing = dot(to / vFar, f * turn);
			float seen = smoothstep(-0.05, 0.5, facing);
			float power = 0.0;
			vTint = vec3(0.0);
			if (!rear && on(${LAMP.low}.0)) { vTint = vec3(1.0, 0.92, 0.78); power = 1.0 + 1.6 * smoothstep(0.85, 1.0, facing); }
			if (rear && on(${LAMP.low}.0)) { vTint = vec3(1.0, 0.05, 0.03); power = 0.3; }
			if (rear && on(${LAMP.brake}.0)) { vTint = vec3(1.0, 0.05, 0.03); power = 0.9; }
			power *= seen;
			// Never smaller than a pixel or two: a far lamp gets weaker instead.
			float size = 0.16 + 0.1 * min(power, 1.5);
			float least = vFar * uPixel * 1.5;
			float shown = max(size, least);
			power *= size * size / (shown * shown);
			power = min(power * mix(1.0, 3.0, smoothstep(60.0, 400.0, vFar)), 2.5);
			vTint *= power * uGain * exp(-vFar * uHaze);
			vec4 view = viewMatrix * vec4(c, 1.0);
			view.xyz += normalize(-view.xyz) * 0.24;
			view.xy += position.xy * shown;
			vAt = position.xy;
			gl_Position = projectionMatrix * view;
			if (power < 0.002) gl_Position = vec4(2.0);
		}`,
		fragmentShader: /* glsl */ `
		varying vec2 vAt;
		varying vec3 vTint;
		void main() {
			float r = length(vAt);
			// Hot in the middle and gone soon after, or it looks like a ball of cotton wool.
			float core = max(1.0 - r, 0.0);
			gl_FragColor = vec4(vTint * core * core * core * (0.35 + 0.9 * core), 1.0);
		}`,
		transparent: true,
		depthWrite: false,
		...LIGHT
	});

const quad = (which: number[]) => {
	const corners: number[] = [];
	const index: number[] = [];
	which.forEach((w, i) => {
		corners.push(-1, -1, w, 1, -1, w, 1, 1, w, -1, 1, w);
		index.push(...[0, 1, 2, 0, 2, 3].map((k) => k + i * 4));
	});
	return { corners: new Float32Array(corners), index };
};

export class Shine {
	readonly object = new Group();
	private readonly data: Float32Array;
	private readonly buffer: InstancedInterleavedBuffer;
	private readonly parts: Record<
		'shade' | 'beam' | 'lamps',
		Mesh<InstancedBufferGeometry, ShaderMaterial>
	>;
	private count = 0;

	constructor(most: number, stands = STANDS) {
		this.data = new Float32Array((most + stands) * SIZE);
		this.buffer = new InstancedInterleavedBuffer(this.data, SIZE);
		this.buffer.setUsage(DynamicDrawUsage);
		const make = (material: ShaderMaterial, which: number[], order: number) => {
			const { corners, index } = quad(which);
			const g = new InstancedBufferGeometry();
			g.setAttribute('position', new BufferAttribute(corners, 3));
			g.setIndex(index);
			['place', 'way', 'frame'].forEach((name, i) =>
				g.setAttribute(name, new InterleavedBufferAttribute(this.buffer, 4, i * 4))
			);
			const mesh = new Mesh(g, material);
			mesh.frustumCulled = false;
			mesh.renderOrder = order;
			this.object.add(mesh);
			return mesh;
		};
		this.parts = {
			shade: make(shade(), [0], 1),
			beam: make(beam(), [0], 2),
			lamps: make(lamps(), [0, 1, 2, 3], 3)
		};
	}

	begin(): void {
		this.count = 0;
	}

	/** One vehicle: place, direction, length and width, lamp heights, half their distance, lamps. */
	put(
		p: { x: number; y: number; z: number; fx: number; fy: number; fz: number },
		size: ArrayLike<number>,
		on: number
	): void {
		const { data } = this;
		const at = this.count++ * SIZE;
		data[at] = p.x;
		data[at + 1] = p.y;
		data[at + 2] = p.z;
		data[at + 3] = on;
		data[at + 4] = p.fx;
		data[at + 5] = p.fy;
		data[at + 6] = p.fz;
		data[at + 7] = size[0]!;
		data[at + 8] = size[1]!;
		data[at + 9] = size[2]!;
		data[at + 10] = size[3]!;
		data[at + 11] = size[4]!;
	}

	/** `lit` is how dark it is, `pixel` the size of a pixel one metre away. */
	end(lit: number, gain: number, pixel: number, haze: number, dull: number): void {
		const { shade, beam, lamps } = this.parts;
		for (const part of [shade, beam, lamps]) part.geometry.instanceCount = this.count;
		this.buffer.clearUpdateRanges();
		this.buffer.addUpdateRange(0, this.count * SIZE);
		this.buffer.needsUpdate = true;
		shade.material.uniforms.uGain!.value = 0.9 + 0.1 * dull - 0.4 * lit;
		beam.visible = lit > 0.03 && this.count > 0;
		// Lit asphalt comes out just under middle grey; twice this burns a queue at the lights white.
		beam.material.uniforms.uGain!.value = lit * 0.2;
		lamps.visible = gain > 0.01 && this.count > 0;
		lamps.material.uniforms.uGain!.value = gain;
		lamps.material.uniforms.uPixel!.value = pixel;
		lamps.material.uniforms.uHaze!.value = haze;
	}

	dispose(): void {
		for (const part of Object.values(this.parts)) {
			part.geometry.dispose();
			part.material.dispose();
		}
	}
}
