// The light of the yards' own lamps, laid over the finished picture by the city's light step: a
// shine round each lamp, a pool under it. Real lights there are none.
import {
	type BufferGeometry,
	Group,
	type InstancedBufferGeometry,
	type Mesh,
	type ShaderMaterial
} from 'three';
import type { Frame } from '../../part';
import type { Kit } from '../../parts';
import { halos, LampLight } from '../../people/lamplight';
import { PER_THING } from '../../people/thing-glsl';
import type { Things } from '../../people/things';
import type { LampAt } from './site';
import { lies } from './skins';
import { off } from '../../render/off';

/** Lamps lit at one time, at most. */
const ROOM = 48;
/** Strength of one lamp, the metres it reaches, and what is left of it where snow throws it back. */
const [POWER, REACH, SNOW] = [8, 9, 0.35];

function blank(): Things {
	const list = Array.from({ length: ROOM }, () => ({
		kind: 'hung',
		x: 0,
		z: 0,
		heading: 0,
		extra: 0.1
	}));
	return { list, rows: new Float32Array(ROOM * PER_THING * 4) } as unknown as Things;
}

export class Glow {
	readonly object = new Group();
	private readonly halo: Mesh;
	private light?: LampLight;
	/** Takes the light step out of the picture again. */
	private leave?: () => void;
	private lamps: readonly LampAt[] = [];
	private power = POWER;

	constructor(
		private readonly kit: Pick<Kit, 'pass'>,
		private readonly there: () => boolean
	) {
		this.halo = halos(blank());
		this.halo.visible = false;
		this.object.add(this.halo);
	}

	/** Which lamps there are from now on. */
	set(lamps: readonly LampAt[]): void {
		this.lamps = lamps.slice(0, ROOM);
		this.fill();
	}

	private fill(): void {
		this.write(this.halo.geometry);
		if (this.light) this.write(this.inner(this.light).geometry);
	}

	private inner(light: LampLight): Mesh<BufferGeometry, ShaderMaterial> {
		return (light as unknown as { mesh: Mesh<BufferGeometry, ShaderMaterial> }).mesh;
	}

	private write(geometry: BufferGeometry): void {
		const [at, how] = [geometry.getAttribute('at'), geometry.getAttribute('how')];
		this.lamps.forEach(({ x, y, z, over, power }, i) => {
			at.setXYZW(i, x, y, z, REACH);
			how.setXYZ(i, this.power * power, 0.1, over);
		});
		at.needsUpdate = how.needsUpdate = true;
		(geometry as InstancedBufferGeometry).instanceCount = this.lamps.length;
	}

	update(frame: Frame): void {
		this.halo.visible = frame.air.night > 0.02 && this.lamps.length > 0;
		const power = POWER * (1 - (1 - SNOW) * lies(frame.air.snow));
		if (this.halo.visible && Math.abs(power - this.power) > 0.2) {
			this.power = power;
			this.fill();
		}
		if (this.light || !this.halo.visible) return;
		// The step costs a copy of the picture, so it joins on the first evening in a yard.
		this.light = new LampLight(blank(), this.there);
		const { geometry } = this.inner(this.light);
		this.write(geometry);
		this.leave = this.kit.pass(this.light);
	}

	dispose(): void {
		off(this.halo);
		this.leave?.();
	}
}
