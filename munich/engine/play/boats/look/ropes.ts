// The ropes boats lie at. Each is a chain of a few links that sags by as much as it is longer than
// the way from ring to post, dips into the lake when it hangs low, and is drawn anew each frame.
import {
	BufferAttribute,
	BufferGeometry,
	DynamicDrawUsage,
	Mesh,
	MeshStandardMaterial
} from 'three';
import { LEVEL } from '../../../lake/place';
import { weathered } from '../../../surface';

const LINKS = 9;
const SIDES = 5;
const THICK = 0.0085;

export class Ropes {
	readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
	private readonly place: Float32Array;
	private readonly normal: Float32Array;
	private used = 0;

	constructor(private readonly most: number) {
		const points = most * (LINKS + 1) * SIDES;
		this.place = new Float32Array(points * 3);
		this.normal = new Float32Array(points * 3);
		const along = new Float32Array(points * 2);
		const index: number[] = [];
		for (let r = 0; r < most; r++)
			for (let i = 0; i <= LINKS; i++)
				for (let k = 0; k < SIDES; k++) {
					const at = (r * (LINKS + 1) + i) * SIDES + k;
					along.set([(i / LINKS) * 1.6, k / SIDES], at * 2);
					if (i === LINKS) continue;
					const next = at - k + ((k + 1) % SIDES);
					index.push(at, next, at + SIDES, next, next + SIDES, at + SIDES);
				}
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(this.place, 3).setUsage(DynamicDrawUsage));
		g.setAttribute('normal', new BufferAttribute(this.normal, 3).setUsage(DynamicDrawUsage));
		g.setAttribute('uv', new BufferAttribute(along, 2));
		g.setIndex(index);
		const material = weathered(new MeshStandardMaterial({ color: 0xa89878, roughness: 0.95 }), {
			colour: /* glsl */ `
			float lay = fract(vUv.x / 0.022 + vUv.y * 1.0);
			diffuseColor.rgb *= 0.45 + 0.6 * (1.0 - pow(abs(lay * 2.0 - 1.0), 2.0));
			diffuseColor.rgb *= 1.0 - 0.55 * smoothstep(${(LEVEL + 0.12).toFixed(2)}, ${(LEVEL + 0.02).toFixed(2)}, vCity.y);`
		});
		material.defines = { ...material.defines, USE_UV: '' };
		this.mesh = new Mesh(g, material);
		this.mesh.frustumCulled = false;
		this.mesh.castShadow = this.mesh.receiveShadow = true;
		this.mesh.renderOrder = -2;
		this.mesh.name = 'ropes';
	}

	/** One rope of a length between two points of the city. */
	hang(a: readonly number[], b: readonly number[], long: number): void {
		if (this.used >= this.most) return;
		const [dx, dy, dz] = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
		const flat = Math.hypot(dx, dz) || 1e-3;
		const far = Math.hypot(flat, dy);
		const sag = Math.sqrt(Math.max((long - far) * far * 0.375, 0));
		const [sx, sz] = [-dz / flat, dx / flat];
		let at = this.used++ * (LINKS + 1) * SIDES * 3;
		for (let i = 0; i <= LINKS; i++) {
			const t = i / LINKS;
			const y = a[1]! + dy * t - 4 * sag * t * (1 - t);
			const slope = (dy - 4 * sag * (1 - 2 * t)) / flat;
			const k = 1 / Math.hypot(1, slope);
			for (let c = 0; c < SIDES; c++, at += 3) {
				const angle = (c / SIDES) * Math.PI * 2;
				const [side, up] = [Math.cos(angle), Math.sin(angle)];
				// Up from the rope is across its slope.
				const nx = sx * side - (dx / flat) * slope * k * up;
				const nz = sz * side - (dz / flat) * slope * k * up;
				const ny = k * up;
				this.normal[at] = nx;
				this.normal[at + 1] = ny;
				this.normal[at + 2] = nz;
				this.place[at] = a[0]! + dx * t + nx * THICK;
				this.place[at + 1] = y + ny * THICK;
				this.place[at + 2] = a[2]! + dz * t + nz * THICK;
			}
		}
	}

	done(): void {
		const { geometry } = this.mesh;
		geometry.setDrawRange(0, this.used * LINKS * SIDES * 6);
		geometry.attributes.position!.needsUpdate = true;
		geometry.attributes.normal!.needsUpdate = true;
		this.used = 0;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
	}
}
