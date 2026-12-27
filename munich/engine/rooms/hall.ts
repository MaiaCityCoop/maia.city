// One room, ready to be drawn: its meshes, its materials and its light, set at its place in the
// city. The city, the page that shows a single room and the light bake all build it through here.
import {
	DataTexture,
	Group,
	InstancedMesh,
	type Material,
	Mesh,
	type Texture,
	WebGLCubeRenderTarget
} from 'three';
import type { HeightAt } from '../../city/height';
import type { Air } from '../part';
import type { Light } from '../sky/light';
import type { GROUPS, Room, RoomKit, V3 } from './contract';
import { glow, panes, surface } from './material';
import { RoomLight } from './mix';
import { sheets } from './openings';
import { drawn, type Photographs, photograph } from './pictures';
import { Stand } from './stand';
import type { LightFile } from './store';
import { SUNS, sunShares } from './suns';
import { aimSun, newOutside, outsideOf, roomUniforms } from './uniforms';

const middleOf = (room: Room): V3 => {
	const xs = room.outline.map((p) => p[0]);
	const zs = room.outline.map((p) => p[1]);
	return [(Math.min(...xs) + Math.max(...xs)) / 2, 2.2, (Math.min(...zs) + Math.max(...zs)) / 2];
};

/** Lamps come on in the dusk and under a dark sky, and the last visitors leave at half past ten. */
function burning(room: Room, group: (typeof GROUPS)[number], air: Air): number {
	if (room.burns) return room.burns(group, air);
	if (group === 'candles') return 1;
	const dull = Math.max(air.night, Math.min(Math.max((air.cover - 0.75) * 4, 0), 1) * 0.6);
	return air.hour > 6 && air.hour < 22.5 ? Math.min(dull * 1.6, 1) : 0;
}

export class Hall {
	readonly object = new Group();
	readonly uniforms = roomUniforms();
	readonly outside = newOutside();
	readonly stand: Stand;
	light?: RoomLight;
	photographs: Photographs | null = null;
	/** Where its reflections were taken from. */
	readonly mirror: V3;
	/** The open doors, shown while the city behind them is not drawn. */
	readonly cards: Mesh;
	built = false;
	private readonly shares = new Float32Array(SUNS.length);
	private readonly way: V3 = [0, 1, 0];
	private work?: Generator<void, void, void>;
	private readonly owned: { dispose(): void }[] = [];
	private readonly movers: Mesh[] = [];

	constructor(
		readonly room: Room,
		height: HeightAt,
		private readonly reflections: Texture = new WebGLCubeRenderTarget(1).texture,
		private readonly baking = false
	) {
		this.stand = new Stand(room, height);
		this.mirror = room.mirror ?? middleOf(room);
		this.object.name = `room ${room.name}`;
		this.object.matrixAutoUpdate = false;
		this.object.matrix.copy(this.stand.toCity);
		const u = this.uniforms;
		u.uToRoom.value.copy(this.stand.toRoom);
		u.uTurnRoom.value.setFromMatrix4(this.stand.toRoom);
		u.uMirrorAt.value.set(...this.mirror);
		const xs = room.outline.map((p) => p[0]);
		const zs = room.outline.map((p) => p[1]);
		u.uRoomLow.value.set(Math.min(...xs), 0, Math.min(...zs));
		u.uRoomHigh.value.set(Math.max(...xs), room.height, Math.max(...zs));
		const pillars = room.pillars ?? [];
		u.uPillarCount.value = Math.min(pillars.length, u.uPillar.value.length);
		pillars
			.slice(0, u.uPillar.value.length)
			.forEach(({ at, r, top }, i) => u.uPillar.value[i]!.set(...at, r, top ?? room.height));
		const glass = panes(room, u);
		this.cards = new Mesh(sheets(room.doors), glass);
		this.cards.name = 'open doors';
		const windows = new Mesh(sheets(room.windows), glass);
		windows.name = 'windows';
		windows.visible = room.windows.length > 0;
		for (const mesh of [this.cards, windows]) {
			mesh.matrixAutoUpdate = false;
			this.object.add(mesh);
			this.owned.push(mesh.geometry);
		}
		this.owned.push(glass);
	}

	private kit(): RoomKit {
		const { room, uniforms, object, owned, movers } = this;
		const keep = <T extends { dispose(): void }>(it: T): T => {
			owned.push(it);
			return it;
		};
		return {
			object,
			baking: this.baking,
			surface: (s) => keep(surface(room, uniforms, this.reflections, s)),
			glow: (group, colour, strong): Material => keep(glow(room, uniforms, group, colour, strong)),
			add: (mesh, { casts = false, bakes = true } = {}) => {
				mesh.castShadow = casts;
				mesh.receiveShadow = true;
				mesh.userData.bakes = bakes;
				mesh.updateMatrix();
				mesh.matrixAutoUpdate = false;
				keep(mesh.geometry);
				if (mesh instanceof InstancedMesh) keep(mesh);
				movers.push(mesh);
				object.add(mesh);
				return mesh;
			},
			picture: (file, { colour = true } = {}) => keep(photograph(this.photographs, file, colour)),
			draw: (width, height, at) =>
				keep(this.baking ? new DataTexture(new Uint8Array(4), 1, 1) : drawn(width, height, at))
		};
	}

	/** Builds the next piece, or with `all` the whole room; true once it stands. */
	build(all = true): boolean {
		if (this.built) return true;
		this.work ??= this.room.build(this.kit()) ?? undefined;
		while (this.work && !this.work.next().done) if (!all) return false;
		this.built = true;
		return true;
	}

	lit(file: LightFile): void {
		const light = new RoomLight(file);
		this.light = light;
		const u = this.uniforms;
		u.tRoomLight.value = light.texture;
		u.uGridMin.value.set(...light.meta.min);
		u.uGridSize.value.set(...light.meta.size);
		u.uCell.value = light.meta.cell;
	}

	/** Lets the city's light in; true when it has changed enough to mirror it anew. */
	shine(light: Light, air: Air, slack = 0.015): boolean {
		const { outside: o, uniforms: u, light: baked, shares, room } = this;
		outsideOf(light, air, o);
		aimSun(u, this.stand, room.windows, o);
		u.uLamps.value = o.lux * burning(room, 'lamps', air);
		u.uCandles.value = o.lux * burning(room, 'candles', air);
		if (!baked) return false;
		sunShares(o.dir.toArray(this.way), shares);
		const { sets } = baked.meta;
		for (let s = 0; s < sets.length; s++) {
			const { name } = sets[s]!;
			const c = baked.colours;
			if (name === 'sky') o.sky.toArray(c, s * 3);
			else if (name === 'land') o.land.toArray(c, s * 3);
			else if (name === 'lamps') c.fill(u.uLamps.value, s * 3, s * 3 + 3);
			else if (name === 'candles') c.fill(u.uCandles.value, s * 3, s * 3 + 3);
			else {
				o.sun.toArray(c, s * 3);
				const share = shares[Number(name.slice(3))]!;
				for (let k = 0; k < 3; k++) c[s * 3 + k]! *= share;
			}
		}
		return baked.update(slack);
	}

	/** Shadows of the city's own houses would fall into the room through its walls. */
	shaded(on: boolean): void {
		for (const mesh of this.movers) mesh.receiveShadow = on;
	}

	dispose(): void {
		for (const it of this.owned) it.dispose();
		this.light?.dispose();
	}
}
