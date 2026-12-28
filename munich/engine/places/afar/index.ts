// What stands for good in a city that streams, for the places that come only when somebody is near:
// the small shapes by which one knows them from the other end of the town, and what a page asks for
// once, when it opens: the rides of the fair and the games, which answer when their place is there.
import { Group, type Material, Mesh } from 'three';
import { Playing } from '../../../modules/play';
import { bareOfHacker } from '../../hacker/seam';
import type { Offers } from '../../move/offers';
import type { Indoors } from '../../move/space';
import type { Frame, Part } from '../../part';
import type { Kit } from '../../parts';
import { speck } from '../../stadium/build/speck';
import { setDown } from '../../stadium/came';
import { stadiumRooms } from '../../stadium/seam';
import { isOpen } from '../../wiesn/fest';
import { tentRooms } from '../../wiesn/inside/plan';
import { onField } from '../../wiesn/layout';
import { roomsOf } from '../../wiesn/ride';
import { intoCity } from '../../wiesn/ride/all';
import { ridesOf, stands } from '../../wiesn/stands';
import { tentSeats } from '../../wiesn/visit/benches';
import { farBridge } from './bridge';
import { farFair } from './fair';
import { Sheet } from './sheet';

/** What each of them stands for: a place or a piece of one (engine/stream/budget.ts). */
const [STADIUM, BRIDGE, FAIR] = [
	'Stadium on Grünwalder Straße',
	'Hackerbrücke',
	'Oktoberfest'
] as const;

export class Afar implements Part, Offers {
	readonly layer = 'facades' as const;
	readonly object = new Group();
	readonly rides;
	/** They wake and sleep by themselves, as soon as there is room for them (modules/play). */
	readonly playing: Playing;
	/** What one walks on in all of them: numbers alone, which weigh nothing. */
	readonly indoors: Indoors;
	/** The stands of the stadium by themselves: the menu asks for just these before it offers a match,
	 * and whoever leaps there stands on them while they are still being built. */
	readonly stadium: Part & { indoors: Indoors } = {
		...{ layer: 'facades', object: new Group(), indoors: stadiumRooms },
		...{ update() {}, dispose() {} }
	};
	/** The plain houses of the map in whose place one of these stands always. */
	readonly instead = [STADIUM] as const;
	private readonly shapes = new Map<string, Mesh>();
	private readonly there = new Set<string>();
	private readonly lamps: Mesh;

	constructor(kit: Kit) {
		const { height, renderer, scene, modules } = kit;
		this.object.name = 'places from afar';
		const stadium = speck();
		setDown(stadium);
		const bridge = new Sheet();
		farBridge(bridge, bareOfHacker(height));
		const skin = stadium.material as Material;
		const { day, lamps } = farFair(onField(height));
		this.lamps = lamps;
		const fair = new Mesh(day.geometry(), skin);
		for (const it of [fair, lamps]) {
			it.applyMatrix4(intoCity());
			it.updateMatrix();
		}
		for (const [name, mesh] of [
			[STADIUM, stadium],
			[BRIDGE, new Mesh(bridge.geometry(), skin)],
			[FAIR, fair]
		] as const) {
			mesh.name = `${name} from afar`;
			mesh.matrixAutoUpdate = false;
			this.shapes.set(name, mesh);
			this.object.add(mesh);
		}
		lamps.matrixAutoUpdate = false;
		this.object.add(lamps);
		this.rides = ridesOf(kit);
		this.playing = new Playing({ height, renderer, scene, files: modules });
		const open = () => stands.fair;
		tentSeats.opens(height, open);
		this.indoors = roomsOf([this.playing.indoors, this.rides.indoors, tentRooms(height, open)]);
		this.object.add(this.playing.object);
	}

	/** A place is there now, or has gone: in that very frame its small shape goes or is back. */
	replace(name: string, there: boolean): void {
		if (there) this.there.add(name);
		else this.there.delete(name);
		const shape = this.shapes.get(name);
		if (shape) shape.visible = !there;
	}

	update({ air }: Frame): void {
		const fair = isOpen(air.season) && !this.there.has(FAIR);
		this.shapes.get(FAIR)!.visible = fair;
		this.lamps.visible = fair && air.night > 0.05;
	}

	dispose(): void {
		for (const { geometry } of [...this.shapes.values(), this.lamps]) geometry.dispose();
		(this.shapes.get(STADIUM)!.material as Material).dispose();
		(this.lamps.material as Material).dispose();
		this.playing.dispose();
	}
}
