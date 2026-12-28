// The games of the city as one of its parts. It costs a distance a picture until somebody comes
// near one; then its files are fetched, its worker starts, and when they have gone it all goes.
import { Group, type Object3D, type PerspectiveCamera, Scene, type WebGLRenderer } from 'three';
import type { HeightAt } from '../../city/height';
import type { Frame, Part } from '../../engine/part';
import type { Indoors } from '../../engine/move/space';
import { Ahead } from '../../engine/render/ahead';
import type { Manifest } from '../door/contract';
import { type Line, Link } from '../door/link';
import type { Open } from '../door/player';
import { GAMES } from '../list';
import { keeps } from './found';
import { floorsOf, groundOf } from './place';
import type { Room } from './room';
import { Voices } from './voice';

/** Where the files lie that are fetched only when somebody is near a game. */
export type Addresses = {
	player: string;
	quickjs: string;
	games: Record<string, string>;
	/** What draws a game. A bundler that can split it off leaves it out until it is wanted. */
	room: () => Promise<{ Room: typeof Room }>;
};
/** Metres at which a game wakes up and goes to sleep, and how high above it nobody counts. */
const [WAKES, SLEEPS, HIGH] = [120, 150, 70];

const wet = (air: Frame['air']): boolean =>
	air.rain > 0.08 || air.snowfall > 0.08 || air.snow > 0.12;
/** Whether a game is there now: at its hours, and some only while it is dry. */
export function opens({ open: [from, to] = [0, 24], dry }: Manifest, air: Frame['air']): boolean {
	return air.hour >= from && air.hour < to && !(dry && wet(air));
}
/** Whether it goes on: whoever plays may finish after its hours, but nobody plays on in the rain. */
export const stays = (it: Manifest, air: Frame['air'], plays: boolean): boolean =>
	opens(it, air) || (plays && !(it.dry && wet(air)));

export type Site = {
	height: HeightAt;
	files?: Addresses;
	/** With them the shaders of a game are made beside the running picture. */
	renderer?: WebGLRenderer;
	scene?: Scene;
};

const bytes = async (url: string): Promise<Uint8Array<ArrayBuffer>> => {
	const answer = await fetch(url);
	if (!answer.ok) throw new Error(`${url} is not there`);
	return new Uint8Array(await answer.arrayBuffer());
};

export class Playing {
	readonly object = new Group();
	readonly rooms: Room[] = [];
	readonly indoors: Indoors;
	readonly height: HeightAt;
	/** How high something solid of the city stands at a point; whoever walks here brings it. */
	solid?: (x: number, y: number, z: number) => number;
	private readonly voices = new Voices();
	private readonly coming = new Set<string>();
	/** Games that broke down; they stay away until the page is opened again. */
	readonly broken = new Map<string, string>();
	private camera?: PerspectiveCamera;
	private closed = false;
	/** Where the place of the games comes and goes (engine/stream) they wait for it to be there. */
	private rests = false;

	constructor(
		private readonly site: Site,
		readonly list: readonly Manifest[] = GAMES
	) {
		this.height = site.height;
		this.indoors = floorsOf(list, site.height);
		this.object.name = 'games';
		this.object.userData.playing = this;
	}

	update({ dt, camera, above, air }: Pick<Frame, 'dt' | 'camera' | 'above' | 'air'>): void {
		if (!this.site.files) return;
		this.rests = false;
		this.camera = camera;
		const { x, z } = camera.position;
		for (const it of this.list) {
			const far = Math.hypot(it.place.at[0] - x, it.place.at[1] - z);
			const room = this.rooms.find(({ manifest }) => manifest === it);
			// When the season turns they go and come again, dressed for it; whoever plays ends first.
			const turned = !!room && !room.plays && room.season !== air.season;
			const shut = !!room && !stays(it, air, room.plays) && room.packs(dt, air.snowfall > air.rain);
			if (room && (far > SLEEPS || turned || shut)) this.close(room);
			else if (!room && far < WAKES && above < HIGH && opens(it, air))
				void this.wake(it, air.season);
		}
		for (let i = this.rooms.length - 1; i >= 0; i--) {
			const room = this.rooms[i]!;
			if (room.update(dt, camera)) continue;
			this.broken.set(room.manifest.name, room.link.why);
			console.warn(`the game ${room.manifest.name} is over: ${room.link.why}`);
			this.close(room);
		}
	}

	private close(room: Room): void {
		room.leave();
		room.dispose();
		this.rooms.splice(this.rooms.indexOf(room), 1);
	}

	/** Fetches a game and starts it. Whatever goes wrong, the city only has one game less. */
	async wake(manifest: Manifest, season: Frame['air']['season']): Promise<void> {
		const { files, height } = this.site;
		const { name, kind, runs, print, steps, place } = manifest;
		const url = files?.games[name];
		if (!url || this.coming.has(name) || this.broken.has(name)) return;
		this.coming.add(name);
		try {
			const [file, quickjs, { Room }] = await Promise.all([
				bytes(url),
				runs === 'script' ? bytes(files.quickjs) : undefined,
				files.room()
			]);
			const start = await groundOf(manifest, seedOf(name), height, this.solid);
			// The city may have been closed in the meantime: then no worker is started for it.
			if (this.closed || this.rests) return void this.coming.delete(name);
			const line = new Worker(files.player, { type: 'module' }) as unknown as Line;
			const link = new Link(line, steps, kind === 'grow');
			const open: Open = {
				kind,
				runs,
				bytes: file,
				print,
				quickjs,
				...{ size: place.size, around: place.around, below: place.below },
				steps,
				start
			};
			link.open(open);
			const room = new Room(manifest, link, height, season, {
				voice: (sound, at, loud, pitch) => this.voices.play(sound, at, loud, pitch, this.camera!),
				ready: (object) => this.ready(object),
				heard: (waves) => {
					this.voices.made ??= waves;
				},
				gives: ({ name, gift }) => keeps(name, gift)
			});
			this.rooms.push(room);
			this.object.add(room.object);
		} catch (error) {
			this.broken.set(name, String(error));
			console.warn(`the game ${name} did not start:`, error);
		}
		this.coming.delete(name);
	}

	/** Makes the shaders of something before anybody sees it, so that no picture waits for them. */
	private async ready(object: Object3D): Promise<void> {
		const { renderer, scene } = this.site;
		if (!renderer || !scene || !this.camera) return;
		const ahead = new Ahead(renderer, scene, this.camera, new Scene());
		await ahead.compile(object);
		ahead.dispose();
	}

	/** Everything goes until somebody comes near once more. */
	rest(): void {
		this.rests = true;
		for (const room of [...this.rooms]) this.close(room);
	}

	dispose(): void {
		this.closed = true;
		this.rest();
		this.voices.dispose();
	}
}

/** Every visit throws other dice, but no module ever learns the time. */
let visits = 0;
function seedOf(name: string): number {
	let hash = 2166136261 ^ ++visits;
	for (const c of name) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
	return hash >>> 1;
}

/** For a city that streams: somebody is near one of them. Who plays there, and on what, the city knows
 * from the beginning (engine/places/afar); this only wakes them and puts them to sleep. */
function near(scene: Scene): Part {
	const { playing } = scene.getObjectByName('games')!.userData as { playing: Playing };
	return {
		...{ layer: 'people', object: new Group() },
		update: (frame) => playing.update(frame),
		dispose: () => playing.rest()
	};
}

type Kit = Site & { modules?: Addresses; comes?: ReadonlySet<string> };
/** For engine/parts.ts. */
export function buildGames(site: Kit): Part & { indoors?: Indoors } {
	if (site.comes?.has('games')) return near(site.scene!);
	const playing = new Playing({ ...site, files: site.modules });
	return {
		layer: 'people',
		object: playing.object,
		indoors: playing.indoors,
		update: (frame) => playing.update(frame),
		dispose: () => playing.dispose()
	};
}
