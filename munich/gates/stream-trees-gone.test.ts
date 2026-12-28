// What a stand of trees put on the card is off it again when it goes: also the cards of its far
// trees, which used to stay for good, four megabytes each time a small city was built anew.
import { expect, setDefaultTimeout, test } from 'bun:test';
import type { BufferGeometry, Material, Mesh } from 'three';
import { growAll } from '../engine/plants';
import { attributesOf, Stand } from '../engine/plants/stand';

setDefaultTimeout(120_000);

test('a stand that goes takes all it drew with along', () => {
	const { models } = growAll();
	const trees = Array.from({ length: 900 }, (_, i) => ({
		...{ x: (i % 30) * 90, y: 0, z: Math.floor(i / 30) * 90, turn: i },
		...{ model: i % models.length, tall: 15, wide: 9 }
	}));
	const stand = new Stand(trees, models, models.map(attributesOf));
	const left = new Set<BufferGeometry | Material>();
	stand.group.traverse((o) => {
		const { geometry, material, customDepthMaterial } = o as Mesh;
		for (const it of [geometry, material as Material, customDepthMaterial]) {
			if (!it) continue;
			left.add(it);
			(it as Material).addEventListener('dispose', () => left.delete(it));
		}
	});
	expect(left.size).toBeGreaterThan(30);
	stand.dispose();
	expect(left.size).toBe(0);
});
