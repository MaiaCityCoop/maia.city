// What a place drew with goes with it. The parts of the city were written for a page that is closed
// when one has had enough of them, so most give back their shapes and pictures and forget their
// materials; three then keeps every written shader for good, and all that hangs on it.
import { Material, type Mesh, type Object3D } from 'three';

type Drawn = Mesh & { customDepthMaterial?: Material; customDistanceMaterial?: Material };

/** The materials of everything below an object, those of its shadows too. */
function materialsIn(root: Object3D): Set<Material> {
	const found = new Set<Material>();
	root.traverse((it) => {
		const { material, customDepthMaterial, customDistanceMaterial } = it as Drawn;
		for (const one of [material, customDepthMaterial, customDistanceMaterial].flat())
			if (one) found.add(one);
	});
	return found;
}

export class Owned {
	/** Materials that came into the world with a place, and how many places draw with each. */
	private readonly born = new Set<Material>();
	private readonly users = new Map<Material, number>();

	/** To be asked before a place is built: whatever material is made from now on has a higher one. */
	now(): number {
		return new Material().id;
	}

	/** A place stands, and draws with these until it gives them back. */
	take(root: Object3D, since: number): Set<Material> {
		const all = materialsIn(root);
		for (const it of all) {
			this.users.set(it, (this.users.get(it) ?? 0) + 1);
			if (it.id > since) this.born.add(it);
		}
		return all;
	}

	/** It goes. What the city had before any place came, or another one draws with, stays. */
	give(all: Iterable<Material>): void {
		for (const it of all) {
			const left = (this.users.get(it) ?? 1) - 1;
			if (left) this.users.set(it, left);
			else {
				this.users.delete(it);
				if (this.born.delete(it)) it.dispose();
			}
		}
	}
}
