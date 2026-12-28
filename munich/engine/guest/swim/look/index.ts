// The picture of swimming, joined to the city: one's own arms at the water, the world under it, the
// glass before the eye, and what hangs on the banks for swimmers. Nothing of it is made before
// somebody comes near the water, and the full-screen step runs only while the eye is wet.
//
//   const look = new SwimLook(city, swims, body);
//   if (look.follow(time)) ...          // the arms of a swimmer instead of the walker's body
//   look.update(time, dt);              // before the city is drawn
import { Group, type Mesh, type Object3D, Vector2, Vector3 } from 'three';
import type { City } from '../../../city';
import type { Mover } from '../../../move/mover';
import { inLake } from '../../../lake/seam';
import type { Pass } from '../../../render/pipeline';
import { sky } from '../../../sky/uniforms';
import type { WaterPart } from '../../../water';
import { still, waterAt } from '../../../water/surface';
import type { Guest } from '../../body';
import type { BodyMesh } from '../../body/mesh';
import type { Swim } from '..';
import { Others } from '../others';
import { HAND } from '../swimmer';
import { Below } from './below';
import { Lens } from './lens';
import { newWet, wetMaterial } from './skin';
import { Strokes } from './strokes';
import { Things } from './things';

/** Metres around the eye within which water makes the arms and the world below ready. */
const READY = 25;
/** Seconds until the last drop has run off the eye. */
const RUNS_OFF = 5;
/** What a metre of the Isar and of the lake swallows, and the colour each gives back. */
const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);
const ISAR = { swallow: v3(0.5, 0.28, 0.36), own: v3(0.075, 0.125, 0.1) };
const LAKE = { swallow: v3(0.85, 0.5, 1.05), own: v3(0.045, 0.062, 0.025) };
const BROWN = { swallow: v3(1.6, 1.9, 2.6), own: v3(0.25, 0.243, 0.196) };

/** Seen from the side, lit water is brighter than the little of it that comes back out on top. */
const LIT = v3(1.65, 1.95, 1.8);

/** The pixels the picture is drawn with; a screen may show more of them (render/gather). */
const DRAWN = new Vector2();
const here = still();
const eye = new Vector3();

export class SwimLook {
	readonly object = new Group();
	private readonly strokes = new Strokes();
	private readonly wet = newWet();
	private readonly lens = new Lens();
	private below: Below | null = null;
	private things: Things | null = null;
	/** Other people who bathe. */
	private readonly others: Others;
	private skin: ReturnType<typeof wetMaterial> | null = null;
	private dry: ReturnType<typeof wetMaterial> | null = null;
	private joined = false;
	/** The city's own water: one closed sheet that hides everything while one looks up at it. */
	private readonly sheets: Object3D[] = [];
	/** Metres the river has run by: what hangs in it is carried along with the eye. */
	private readonly drift = new Vector2();
	/** Water on the glass; whether the eye was under in the last frame; when it blew out air. */
	private glass = 0;
	private under = false;
	private blew = 0;

	constructor(
		private readonly city: City,
		private readonly swims: Swim,
		private readonly guest: Guest,
		private readonly mover: Mover,
		private readonly water: WaterPart | null
	) {
		this.object.name = 'swimming';
		this.others = new Others(swims.waters);
		this.object.add(this.others.object);
	}

	private get mesh(): BodyMesh {
		return (this.guest as unknown as { body: BodyMesh }).body;
	}

	/** Moves the arms of somebody who swims; false when one stands on one's own feet. */
	follow(time: number): boolean {
		const { swims, guest, mover } = this;
		const { body, move } = swims;
		if (!body) this.shades(true);
		if (!body) {
			// In the air and on a ladder nothing of the body is shown: the eye alone goes there.
			if (move) guest.object.visible = false;
			return !!move;
		}
		guest.object.visible = true;
		guest.doing.roof = 0;
		this.shades(false);
		const { world } = guest.state;
		guest.pose(this.strokes.pose(body, mover.cam, time, guest.self.tall / 1.8, world));
		return true;
	}

	/** Water takes no shadow the way a road does: that of an arm is a breath, not a black hole. */
	private shades(on: boolean): void {
		(this.guest as unknown as { shade: Mesh }).shade.castShadow = on;
	}

	/** Before the city is drawn: everything that has to do with water and the eye. */
	update(time: number, dt: number): void {
		const { swims, city, mover } = this;
		eye.copy(city.camera.position);
		this.others.update(eye, time, city.air);
		const { sheet } = swims.waters.bed;
		const ground = mover.way === 'foot' && mover.view.zoom < 0.05;
		const near =
			swims.on ||
			(ground && (inLake(eye.x, eye.z) || (!!sheet?.read(eye.x, eye.z) && close(sheet))));
		if (near || this.things) this.hangs(time);
		if (near && !this.below) this.makes();
		const w = waterAt(eye.x, eye.z, time, here);
		const wet = swims.on || (swims.deep > 0.02 && ground);
		if (w) this.drift.set(this.drift.x + w.flowX * dt, this.drift.y + w.flowZ * dt);
		this.colours(eye.x, eye.z);
		this.soaks(wet, w?.level ?? 0);
		this.glasses(wet, w ? w.level - eye.y : -9, w?.depth ?? 0, time, dt);
		this.under = !!w && wet && eye.y < w.level - 0.02;
		if (this.under) this.finds();
		for (const sheet of this.sheets) sheet.visible = !this.under;
		if (!this.under) this.sheets.length = 0;
	}

	private hangs(time: number): void {
		const { ladders, ropes } = this.swims.waters;
		if (!this.things) {
			this.things = new Things(ladders, ropes);
			this.object.add(this.things.object);
		}
		this.things.update(eye, time);
	}

	/** The world below and the second skin of the body, compiled before anybody needs them. */
	private makes(): void {
		if (!this.water) return;
		this.below = new Below(this.swims.waters, this.water.uniforms);
		this.object.add(this.below.object);
		this.skin = wetMaterial(this.mesh.inks, this.wet);
		this.dry = this.mesh.mesh.material as never;
	}

	/** The surfaces over one's head, looked for on every dive: lake and wave come and go. */
	private finds(): void {
		if (this.sheets.length) return;
		this.city.scene.traverse((o) => {
			const lake = (o as Mesh).isMesh && o.name === 'water';
			if (lake || o.name === 'eisbach-water') this.sheets.push(o);
			else if (o.name.startsWith('water, ') && !this.sheets.includes(o.parent!))
				this.sheets.push(o.parent!);
		});
	}

	private colours(x: number, z: number): void {
		const kind = inLake(x, z) ? LAKE : ISAR;
		const brown = kind === LAKE ? 0 : (this.water?.uniforms.uBrown.value ?? 0);
		const { uSwallow, uOwnLight } = this.wet;
		uSwallow.value.copy(kind.swallow).lerp(BROWN.swallow, brown);
		uOwnLight.value.copy(kind.own).lerp(BROWN.own, brown);
		const { r, g, b } = sky.uLand.value;
		uOwnLight.value.multiply(tmp.set(r, g, b));
	}

	/** Which skin the body wears, and how far up it is wet. */
	private soaks(wet: boolean, level: number): void {
		const { swims, skin } = this;
		if (!skin || !this.dry) return;
		const { mesh } = this.mesh;
		mesh.material = wet || swims.soaked > 0.01 ? skin : this.dry;
		this.wet.uSurf.value.set(level, wet ? 1 : 0, swims.wetTo + 0.05, swims.soaked);
	}

	private glasses(wet: boolean, over: number, depth: number, time: number, dt: number): void {
		const { below, lens, swims } = this;
		if (over > 0.02) this.glass = 1;
		else this.glass = Math.max(this.glass - dt / RUNS_OFF, 0);
		const needed = wet && over > -HAND - 0.35;
		this.joins(needed || (this.glass > 0 && swims.on) || this.glass > 0.02);
		if (this.joined) {
			const u = lens.uniforms;
			u.uWater.value.set(wet ? over : -9, time % 600, 0, depth);
			u.uSwallow.value.copy(this.wet.uSwallow.value);
			u.uOwnLight.value.copy(this.wet.uOwnLight.value);
			if (over > 0) u.uOwnLight.value.multiply(LIT);
			u.uRun.value.copy(this.drift);
			u.uGlass.value.x = over > 0.02 ? 0 : this.glass;
		}
		if (!below) return;
		below.object.visible = wet && over > -0.03;
		if (!below.object.visible) return;
		const lake = inLake(eye.x, eye.z) ? 1 : 0;
		const high = this.city.renderer.getDrawingBufferSize(DRAWN).y;
		below.update(eye, eye.y + over, this.drift, lake, lens.uniforms.uOwnLight.value, high);
		const plunge = swims.body?.plunge ?? 0;
		if (!this.under && over > 0.02)
			below.blow(eye.x, eye.y - 0.1, eye.z, time, 60, plunge ? 0.5 : 0.2);
		else if (over > 0.1 && time - this.blew > 1.3) {
			this.blew = time;
			const { yaw } = this.mover.cam;
			below.blow(eye.x + Math.sin(yaw) * 0.16, eye.y - 0.09, eye.z - Math.cos(yaw) * 0.16, time, 9);
		}
	}

	/** Puts the glass into the picture's last steps, or takes it out again. */
	private joins(now: boolean): void {
		if (now === this.joined) return;
		this.joined = now;
		const { passes } = this.city.pipeline;
		if (now) this.city.pipeline.join(this.lens);
		else (passes as Pass[]).splice(passes.indexOf(this.lens), 1);
	}

	dispose(): void {
		this.joins(false);
		this.lens.dispose();
		this.below?.dispose();
		this.things?.dispose();
		this.others.dispose();
		this.skin?.dispose();
	}
}

const tmp = new Vector3();
const close = ({ here: h }: { here: { edge: number } }) => h.edge > -READY;
