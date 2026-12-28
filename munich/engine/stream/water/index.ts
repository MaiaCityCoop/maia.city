// The rivers, streams and lakes of a city that comes as one goes. It is the water of the whole city
// (engine/water) in everything one sees and asks; only its squares, its walls and its stones come
// tile by tile, under the lid of all that streams.
import type { Mesh, WebGLRenderer } from 'three';
import type { Box } from '../../../city/geo';
import type { Arrays } from '../../../city/pack';
import { apart } from '../../eisbach/seam';
import { BOX, lakeAt } from '../../lake/place';
import { inLake } from '../../lake/seam';
import type { Guest, WaterKit, WaterPart } from '../../water';
import { flowing } from '../../water';
import { holes } from '../../water/holes';
import { uniformsFrom, waterMaterial } from '../../water/material';
import { Patches } from '../../water/patches';
import { Stones } from '../../water/stones';
import type { Thing } from '../../water/strewn';
import { wallMaterial } from '../../water/walls';
import type { Frame, Turn } from '../../part';
import { type Stream, whole } from '../index';
import { Basin, ROOM } from './basin';
import { earlyAt } from './early';
import { Lists } from './lists';
import { WaterTiles } from './part';
import type { Addresses, Opened } from './pour';
import { Walk } from './walk';

export type { Addresses } from './pour';

export type Site = Pick<WaterKit, 'scene' | 'height' | 'pass'> & {
	renderer: WebGLRenderer;
	turn: Turn;
	/** The Eisbach wave stands in this city. */
	wave: boolean;
	/** The Kleinhesseloher See comes to it, and answers for its water even before it stands. */
	lake?: boolean;
	/** The southern walk stands in this city, and asks for its river and its ground (walk.ts). */
	south: boolean;
	/** The map's ground in the tiles that are near, for that walk. */
	map?: (near: (box: Box) => boolean) => Promise<Arrays>;
};
export type Rivers = WaterPart & {
	part: WaterTiles;
	basin: Basin;
	/** Kept when the walk beside the river can be built, for whoever opens the page there. */
	begin(at: { x: number; z: number }): Promise<void>;
};

export async function openRivers(site: Site, stream: Stream, files: Addresses): Promise<Rivers> {
	const { renderer, scene, height, pass, turn, wave, lake, south } = site;
	const at = Object.fromEntries(Object.entries(files).map(([id, address]) => [id, whole(address)]));
	const said: Opened = await stream.helper.ask.water.open(at, wave, lake ? BOX : undefined);
	return turn(function* () {
		const basin = new Basin(renderer, said.frame);
		const sheet = new Lists(said.frame, said.rings, height, ROOM);
		const uniforms = uniformsFrom(basin.pictures, basin.meta);
		basin.onPictures = ({ flow, bed }) => {
			uniforms.tFlow.value = flow;
			uniforms.tBed.value = holes.tHoleBed.value = bed;
		};
		basin.sleep();
		yield;
		const material = waterMaterial(uniforms);
		const patches = new Patches({ corner: () => [0, 0] }, basin.bases, material, basin.gnawed);
		basin.onSlot = (slot, corner) => patches.place(slot, corner);
		yield;
		const guests: Guest[] = wave ? [apart] : [];
		if (lake) guests.push({ holds: inLake, waterAt: lakeAt });
		const stones = new Stones(sheet, (x, z) => !guests.some((it) => it.holds(x, z)), []);
		const stone = wallMaterial();
		const { water } = stream.helper.ask;
		const own = { stands: wave, holds: apart.holds };
		const lies = (things: readonly Thing[]) => stones.lies(things);
		const part = new WaterTiles(said.tiles, water, stone, basin, sheet, own, lies);
		const walk = south ? new Walk(said, height, water, site.map) : undefined;
		const dispose = () => {
			walk?.dispose();
			for (const tile of part.object.children)
				for (const wall of tile.children) (wall as Mesh).geometry.dispose();
			stone.dispose();
		};
		const beside = earlyAt(said.early);
		const bed = { sheet, uniforms, material, patches, walls: part.object, stones, beside, dispose };
		const flows = flowing(bed, { scene, pass, guests });
		stream.add(part);
		const update = (frame: Frame) => {
			part.pour();
			if (stream.eye) walk?.update(stream.eye);
			flows.update(frame);
		};
		const begin: Rivers['begin'] = async (at) => walk?.begin(at);
		return { ...flows, update, part, basin, begin };
	});
}
