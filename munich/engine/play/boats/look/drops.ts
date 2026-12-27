// Drops that run off a blade while it flies back, and the few it throws up as it goes in. Each has
// its own time to fall, so a second of a film always finds the same ones in the air.
import {
	DynamicDrawUsage,
	IcosahedronGeometry,
	InstancedMesh,
	Matrix4,
	MeshStandardMaterial
} from 'three';
import { LEVEL } from '../../../lake/place';
import { chance } from '../../../people/random';

const MOST = 120;
/** Seconds between two drops of one blade when it is dripping wet. */
const EVERY = 0.07;
const matrix = new Matrix4();

export class Drops {
	readonly mesh: InstancedMesh<IcosahedronGeometry, MeshStandardMaterial>;
	private used = 0;

	constructor() {
		const material = new MeshStandardMaterial({
			...{ color: 0xaab4b4, roughness: 0.04, transparent: true, opacity: 0.62 }
		});
		this.mesh = new InstancedMesh(new IcosahedronGeometry(1, 1), material, MOST);
		this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = 2;
		this.mesh.name = 'drops';
	}

	/** Lets a blade drip, `wet` from 1 to 0, between two points of its lower edge. */
	drip(a: readonly number[], b: readonly number[], wet: number, seed: number, time: number): void {
		if (wet <= 0.02) return;
		const last = Math.floor(time / EVERY);
		for (let k = 0; k < 8; k++) {
			const n = last - k;
			// Fewer and fewer as it runs dry.
			if (chance(n, seed) > wet) continue;
			const age = time - n * EVERY - 0.02;
			const t = chance(n, seed + 1);
			const y = a[1]! + (b[1]! - a[1]!) * t - 4.9 * age * age;
			if (age < 0 || y < LEVEL) continue;
			const size = 0.0026 + 0.0022 * chance(n, seed + 2);
			this.put(a[0]! + (b[0]! - a[0]!) * t, y, a[2]! + (b[2]! - a[2]!) * t, size, 1 + age * 2.5);
		}
	}

	/** Water thrown up where a blade or a paddle goes in, `age` seconds ago. */
	splash(x: number, z: number, age: number, seed: number, much: number): void {
		if (age < 0 || age > 0.7) return;
		const n = Math.round(10 * much);
		for (let k = 0; k < n; k++) {
			const [r, up, way] = [chance(seed, k), chance(seed, k + 40), chance(seed, k + 80) * 6.283];
			const y = (0.7 + 1.1 * up) * age - 4.9 * age * age;
			if (y < 0) continue;
			const far = 0.05 + (0.2 + 0.5 * r) * age;
			this.put(
				x + Math.cos(way) * far,
				LEVEL + y,
				z + Math.sin(way) * far,
				0.0025 + 0.004 * r * r,
				1.2
			);
		}
	}

	private put(x: number, y: number, z: number, size: number, long: number): void {
		if (this.used >= MOST) return;
		matrix.makeScale(size, size * long, size).setPosition(x, y, z);
		this.mesh.setMatrixAt(this.used++, matrix);
	}

	done(): void {
		this.mesh.count = this.used;
		this.mesh.visible = this.used > 0;
		this.mesh.instanceMatrix.needsUpdate = true;
		this.used = 0;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
		this.mesh.dispose();
	}
}
