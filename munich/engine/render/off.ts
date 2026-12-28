// What a part has drawn with goes when the part goes. three keeps every shader of our own that it has
// drawn once until its material says that it is gone, and with the shader all tables it reads: a part
// that gave back only its shapes left its whole crowd behind, seven megabytes each time.
import { InstancedMesh, type Mesh } from 'three';

/** Takes meshes off the card for good, with the materials that nothing else is drawn with. */
export function off(...meshes: readonly Mesh[]): void {
	for (const mesh of meshes) {
		const { geometry, material, customDepthMaterial, customDistanceMaterial } = mesh;
		geometry.dispose();
		for (const it of [material, customDepthMaterial, customDistanceMaterial].flat()) it?.dispose();
		// Where each of many stands lies on the card beside the shape, and goes by itself.
		if (mesh instanceof InstancedMesh) mesh.dispose();
	}
}
