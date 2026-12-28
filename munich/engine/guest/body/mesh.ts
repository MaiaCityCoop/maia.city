// The body on the graphics card: one skin over all bones, drawn in one call.
import {
	Bone,
	type BufferGeometry,
	Matrix3,
	Matrix4,
	OrthographicCamera,
	type MeshStandardMaterial,
	Skeleton,
	SkinnedMesh,
	Vector2,
	Vector3,
	Vector4
} from 'three';
import { follow } from '../../render/gather/movers';
import { Bars } from './bars';
import { BONES } from './bones';
import { Bones, type Figure } from './figure';
import type { Outfit } from './cloth/outfit';
import { dress, type Self } from './self';
import { bodyMaterial, type Inks } from './paint/material';

/** three's skeleton without its tree of objects: the matrices come from figure.ts, ready made. */
class Frame extends Skeleton {
	constructor() {
		super(Array.from({ length: BONES }, () => new Bone()));
	}
	take(list: readonly Matrix4[]): void {
		for (let i = 0; i < BONES; i++) list[i]!.toArray(this.boneMatrices!, i * 16);
	}
	override update(): void {
		if (this.boneTexture) this.boneTexture.needsUpdate = true;
	}
}

const seen = new Matrix4();

export class BodyMesh {
	readonly bones = new Bones();
	readonly bars = new Bars();
	readonly skeleton = new Frame();
	readonly inks: Inks;
	readonly material: MeshStandardMaterial;
	readonly mesh: SkinnedMesh;

	constructor(shape: BufferGeometry) {
		this.inks = {
			tRelief: { value: null },
			tTone: { value: null },
			uSkin: { value: new Vector4(0.1, 1, 0, 0.8) },
			tCloth: { value: null },
			uWear: { value: Array.from({ length: 8 }, () => new Vector4(0, 0.5, 0.9, 0)) },
			uPolish: { value: new Vector4(0.3, 0.02, 0.03, 0) },
			uTint: { value: Array.from({ length: 8 }, () => new Vector3(0.2, 0.2, 0.22)) },
			uMore: { value: new Vector2() },
			uBar: { value: this.bars.ends },
			uGroup: { value: this.bars.balls },
			uToBody: { value: new Matrix3() },
			uRoof: { value: 0 }
		};
		this.material = bodyMaterial(this.inks);
		this.mesh = new SkinnedMesh(shape, this.material);
		this.mesh.bindMode = 'detached';
		this.mesh.bind(this.skeleton, new Matrix4());
		this.mesh.frustumCulled = false;
		this.mesh.receiveShadow = true;
		follow(this.mesh, this.material);
		this.mesh.onBeforeRender = (_r, _s, camera) => {
			seen.multiplyMatrices(camera.matrixWorldInverse, this.mesh.matrixWorld);
			// The way back from the eye's directions to the body's; a turn is undone by its mirror.
			this.inks.uToBody.value.setFromMatrix4(seen).invert();
			const e = this.inks.uToBody.value.elements;
			const k = 1 / Math.hypot(e[0]!, e[1]!, e[2]!);
			for (let i = 0; i < 9; i++) e[i]! *= k;
		};
	}

	/** Colours and weaves of somebody in some clothes. */
	dress(self: Self, outfit: Outfit): void {
		const { uSkin, uPolish, uTint, uWear, uMore } = this.inks;
		uMore.value.set(self.broad - 1, outfit.gloves ? 1 : 0);
		uSkin.value.set(self.brown, self.blood, 0, 1 / (1 + self.brown * 1.6));
		uPolish.value.set(self.polishR, self.polishG, self.polishB, self.polish);
		dress(self, outfit, uTint.value, uWear.value);
	}

	pose(figure: Figure, bulk = 1): void {
		this.bones.pose(figure);
		this.skeleton.take(this.bones.list);
		this.bars.update(this.bones.list, bulk);
	}
}

/** The plain body, drawn into the sun's maps and nowhere else. */
export function shadeOf(body: BodyMesh, plain: BufferGeometry): SkinnedMesh {
	const shade = new SkinnedMesh(plain, body.material);
	shade.bindMode = 'detached';
	shade.bind(body.skeleton, new Matrix4());
	shade.frustumCulled = false;
	shade.castShadow = true;
	shade.matrixAutoUpdate = false;
	body.mesh.matrixAutoUpdate = false;
	// three draws nothing at all when a shape has less than no corners.
	plain.setDrawRange(0, -1);
	// Of two things with one material only the first hands its numbers to the graphics card, and this
	// one may come first: without this line the sun stood where the lake's mirror had seen it.
	shade.onBeforeRender = body.mesh.onBeforeRender;
	// A lamp with shadows would draw the body six times, once for every side of its cube.
	shade.onBeforeShadow = (_r, _s, _c, from) =>
		shade.geometry.setDrawRange(0, from instanceof OrthographicCamera ? Infinity : -1);
	shade.onAfterShadow = () => shade.geometry.setDrawRange(0, -1);
	return shade;
}
