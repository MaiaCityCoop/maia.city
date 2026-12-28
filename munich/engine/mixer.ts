// Puts kept versions of the city's parts beside the newest ones and shows any mix of them. Each is
// loaded once, when a mix first asks for it, and after that only switched on and off.
import { Scene, type Object3D, type PerspectiveCamera, type WebGLRenderer } from 'three';
import type { HeightAt } from '../city/height';
import { load } from '../city/pack';
import type { Layer, Mix } from '../film/types';
import { KEPT } from '../versions';
import type { Kept, Kit, Lamp, Picture, Shown } from '../versions/version';
import type { Frame } from './part';
import { hosted } from './render/gather/host';

type Stage = {
	scene: Scene;
	camera: PerspectiveCamera;
	renderer: WebGLRenderer;
	height: () => HeightAt;
};
type Air = Pick<Scene, 'fog' | 'background' | 'environment'>;
const NEWEST = 'newest';

/** The version a mix wants of a part, or null for the newest. */
export const wanted = (mix: Mix, part: keyof Mix): string | null =>
	mix[part] && mix[part] !== NEWEST ? mix[part]! : null;

export class Mixer {
	private parts = new Map<string, Shown>();
	private lamps = new Map<string, { lamp: Lamp; room: Scene }>();
	private pictures = new Map<string, Picture>();
	private arrays = new Map<string, ReturnType<typeof load>>();
	private asked = new Map<string, Promise<void>>();
	private lit: string | null = null;
	private newest?: Air;

	/** `own` are the objects of the newest light, which rest while a kept one shines. */
	constructor(
		private stage: Stage,
		private urls: Record<string, string>,
		private own: Object3D[]
	) {}

	/** Loads whatever the mixes name and is not here yet. */
	async prepare(mixes: Mix[]): Promise<void> {
		const jobs = mixes.flatMap((mix) =>
			(Object.keys(mix) as (keyof Mix)[]).map((part) => {
				const name = wanted(mix, part);
				if (!name) return undefined;
				const id = `${part}/${name}`;
				let job = this.asked.get(id);
				if (!job) this.asked.set(id, (job = this.fetch(part, name, id)));
				return job;
			})
		);
		await Promise.all(jobs);
	}

	private async kit(kept: Kept<unknown>, scene: Scene): Promise<Kit> {
		const entries = kept.data.map(async (name) => {
			const url = this.urls[name];
			if (!url) throw new Error(`the map data ${name} is not served`);
			let file = this.arrays.get(name);
			if (!file) this.arrays.set(name, (file = load(url)));
			return [name.split('-')[0]!, (await file).arrays] as const;
		});
		const { camera, renderer, height } = this.stage;
		const data = Object.fromEntries(await Promise.all(entries));
		return { data, scene, camera, renderer, height: height() };
	}

	private async fetch(part: keyof Mix, name: string, id: string): Promise<void> {
		const kept = KEPT[part]?.[name];
		if (!kept) throw new Error(`no kept version ${id}`);
		const { make } = await kept.load();
		if (part === 'light') {
			const room = new Scene();
			const lamp = (make as (kit: Kit) => Lamp)(await this.kit(kept, room));
			room.visible = false;
			this.stage.scene.add(room);
			this.lamps.set(name, { lamp, room });
		} else if (part === 'picture') {
			const kit = await this.kit(kept, this.stage.scene);
			this.pictures.set(name, hosted((make as (kit: Kit) => Picture)(kit), kit.renderer));
		} else {
			const shown = (make as (kit: Kit) => Shown)(await this.kit(kept, this.stage.scene));
			shown.object.visible = false;
			this.stage.scene.add(shown.object);
			this.parts.set(id, shown);
		}
	}

	private get<T>(from: Map<string, T>, name: string): T {
		const hit = from.get(name);
		if (!hit) throw new Error(`the version ${name} was not prepared`);
		return hit;
	}

	show(layers: readonly Layer[], mix: Mix): void {
		const on = new Set(layers.flatMap((l) => (wanted(mix, l) ? [`${l}/${wanted(mix, l)}`] : [])));
		for (const id of on) this.get(this.parts, id);
		for (const [id, part] of this.parts) part.object.visible = on.has(id);
		this.light(wanted(mix, 'light'));
	}

	/** Haze, background and reflections belong to a light, so they change hands with it. */
	private light(name: string | null): void {
		const { scene } = this.stage;
		if (name === this.lit) return;
		if (this.lit === null) {
			const { fog, background, environment } = scene;
			this.newest = { fog, background, environment };
		}
		this.lit = name;
		for (const [id, { room }] of this.lamps) room.visible = id === name;
		for (const object of this.own) object.visible = name === null;
		if (name === null) Object.assign(scene, this.newest);
		else {
			const { room } = this.get(this.lamps, name);
			Object.assign(scene, { fog: room.fog, environment: room.environment });
		}
	}

	lamp(mix: Mix): Lamp | null {
		const name = wanted(mix, 'light');
		return name ? this.get(this.lamps, name).lamp : null;
	}

	picture(mix: Mix): Picture | null {
		const name = wanted(mix, 'picture');
		return name ? this.get(this.pictures, name) : null;
	}

	update(frame: Frame): void {
		for (const part of this.parts.values()) if (part.object.visible) part.update(frame);
	}
}
