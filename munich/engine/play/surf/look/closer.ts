// The finest bodies of a small city: every finger of whoever one stands before. All others lie on the
// card without them (store.ts); these few are grown anew when somebody comes so near, each as a shape
// of its own, and go when others are nearer. Until one is there the next plainer model stands in.
import { type BufferGeometry, type Material, Mesh, Object3D } from 'three';
import { settle } from '../../../render/once';
import type { Store } from './store';

export type Grows = (row: number) => Promise<Store>;

export class Closer {
	readonly object = new Object3D();
	private readonly near = new Map<number, Mesh>();
	/** Who was asked for last, nearest first. */
	private rows: readonly number[] = [];
	private busy = false;
	private gone = false;

	constructor(
		private readonly grows: Grows,
		private readonly geometry: (store: Store) => BufferGeometry,
		private readonly material: Material,
		/** So many may lie on the card at once. */
		private readonly most: number
	) {}

	/** Whether a figure is drawn here, with every finger. */
	has(row: number): boolean {
		return this.near.has(row);
	}

	/** These are to be drawn as fine as can be, the nearest first; whoever is not there is grown. */
	shows(rows: readonly number[]): void {
		this.rows = rows.slice(0, this.most);
		for (const [row, mesh] of this.near) mesh.visible = rows.includes(row);
		void this.fetch();
	}

	private async fetch(): Promise<void> {
		const next = this.rows.find((row) => !this.near.has(row));
		if (this.busy || this.gone || next === undefined) return;
		this.busy = true;
		try {
			this.put(next, await this.grows(next));
			this.busy = false;
		} catch (error) {
			// They stay as plain as they are: nobody asks for them again.
			console.error('nobody at the wave gets nearer than this:', error);
		}
	}

	private put(row: number, store: Store): void {
		if (this.gone) return;
		if (this.near.size >= this.most) {
			const old = [...this.near.keys()].find((it) => !this.rows.includes(it));
			// Everybody who is there is still looked at from close by, so this one comes too late.
			if (old === undefined) return;
			this.leaves(old);
		}
		const mesh = new Mesh(this.geometry(store), this.material);
		mesh.name = 'surfer close by';
		mesh.frustumCulled = false;
		mesh.matrixAutoUpdate = false;
		mesh.receiveShadow = true;
		mesh.visible = false;
		this.near.set(row, mesh);
		this.object.add(mesh);
		settle(mesh);
	}

	private leaves(row: number): void {
		const mesh = this.near.get(row)!;
		this.near.delete(row);
		mesh.removeFromParent();
		mesh.geometry.dispose();
	}

	dispose(): void {
		this.gone = true;
		for (const row of [...this.near.keys()]) this.leaves(row);
	}
}
