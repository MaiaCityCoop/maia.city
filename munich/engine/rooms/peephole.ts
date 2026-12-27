// The way one looks into a room from the street. The building outside has no hole in it, so its
// door is cut out of the picture: the room is drawn first, then this lays an unseen sheet over the
// doorway, just before the closed leaves, and nothing behind the sheet is drawn any more.
import { DoubleSide, Mesh, MeshBasicMaterial } from 'three';
import type { Hall } from './hall';
import { sheets } from './openings';

/** Metres the sheet hangs before the leaves on the building's front. */
const BEFORE = 0.07;

export class Peephole {
	readonly mesh: Mesh;
	private readonly close = { value: 0 };

	constructor(hall: Hall) {
		const material = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide });
		material.onBeforeCompile = (shader) => {
			shader.uniforms.uClose = this.close;
			// Within an arm's length the camera would cut the sheet open; then it lies on the lens.
			shader.vertexShader = shader.vertexShader
				.replace('#include <common>', '#include <common>\nuniform float uClose;')
				.replace(
					'#include <project_vertex>',
					'#include <project_vertex>\nif (uClose > 0.5) gl_Position.z = -0.9999 * gl_Position.w;'
				);
		};
		this.mesh = new Mesh(sheets(hall.room.doors, BEFORE), material);
		this.mesh.name = 'doorways';
		this.mesh.matrixAutoUpdate = false;
		this.mesh.matrix.copy(hall.stand.toCity);
	}

	near(on: boolean): void {
		this.close.value = on ? 1 : 0;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		(this.mesh.material as MeshBasicMaterial).dispose();
	}
}
