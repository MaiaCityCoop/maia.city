// The baked map as the app's bundler serves it. The stand-alone page names its own copies.
import { modules } from '../modules/files';
import buildings from '../assets/buildings.bin?url';
import early from '../assets/early.bin?url';
import ground from '../assets/ground.bin?url';
import lake from '../assets/lake.bin?url';
import lines from '../assets/lines.bin?url';
import props from '../assets/props.bin?url';
import street from '../assets/street/things.bin?url';
import streets from '../assets/streets.bin?url';
import terrain from '../assets/terrain.bin?url';
import builder from '../engine/stream/worker.ts?worker&url';
import under from '../assets/under.bin?url';
import isartor1 from '../assets/under-isartor-1.bin?url';
import isartor2 from '../assets/under-isartor-2.bin?url';
import karlsplatz1 from '../assets/under-karlsplatz-1.bin?url';
import karlsplatz2 from '../assets/under-karlsplatz-2.bin?url';
import karlsplatz3 from '../assets/under-karlsplatz-3.bin?url';
import karlsplatz4 from '../assets/under-karlsplatz-4.bin?url';
import karlsplatz5 from '../assets/under-karlsplatz-5.bin?url';
import marienplatz1 from '../assets/under-marienplatz-1.bin?url';
import marienplatz2 from '../assets/under-marienplatz-2.bin?url';
import marienplatz3 from '../assets/under-marienplatz-3.bin?url';
import marienplatz4 from '../assets/under-marienplatz-4.bin?url';
import odeonsplatz1 from '../assets/under-odeonsplatz-1.bin?url';
import odeonsplatz2 from '../assets/under-odeonsplatz-2.bin?url';
import odeonsplatz3 from '../assets/under-odeonsplatz-3.bin?url';
import sendlingerTor1 from '../assets/under-sendlinger-tor-1.bin?url';
import sendlingerTor2 from '../assets/under-sendlinger-tor-2.bin?url';
import sendlingerTor3 from '../assets/under-sendlinger-tor-3.bin?url';
import water from '../assets/water.bin?url';
import tornBuildings from '../versions/data/buildings-182ed88d.bin?url';
import plainBuildings from '../versions/data/buildings-65703b55.bin?url';
import wholeGround from '../versions/data/ground-3309fe29.bin?url';
import firstGround from '../versions/data/ground-b3b0c9ff.bin?url';
import firstProps from '../versions/data/props-c0c61668.bin?url';

const kept = {
	'buildings-182ed88d': tornBuildings,
	'buildings-65703b55': plainBuildings,
	'ground-3309fe29': wholeGround,
	'ground-b3b0c9ff': firstGround,
	'props-c0c61668': firstProps
};

/** The light of each floor of the stations; one is fetched when somebody comes near it. */
const stations = {
	'isartor-1': isartor1,
	'isartor-2': isartor2,
	'karlsplatz-1': karlsplatz1,
	'karlsplatz-2': karlsplatz2,
	'karlsplatz-3': karlsplatz3,
	'karlsplatz-4': karlsplatz4,
	'karlsplatz-5': karlsplatz5,
	'marienplatz-1': marienplatz1,
	'marienplatz-2': marienplatz2,
	'marienplatz-3': marienplatz3,
	'marienplatz-4': marienplatz4,
	'odeonsplatz-1': odeonsplatz1,
	'odeonsplatz-2': odeonsplatz2,
	'odeonsplatz-3': odeonsplatz3,
	'sendlinger-tor-1': sendlingerTor1,
	'sendlinger-tor-2': sendlingerTor2,
	'sendlinger-tor-3': sendlingerTor3
};

/** All that comes in tiles: a small city fetches those it comes near. */
const named = (all: Record<string, string>) =>
	Object.fromEntries(
		Object.entries(all).map(([file, url]) => [file.replace(/^.*\/|\.bin$/g, ''), url])
	);
const cut = import.meta.glob<string>('../assets/tiles/*.bin', {
	query: '?url&no-inline',
	import: 'default',
	eager: true
});
const paved = import.meta.glob<string>('../assets/tiles/ground/*.bin', {
	query: '?url&no-inline',
	import: 'default',
	eager: true
});
const rivers = import.meta.glob<string>('../assets/tiles/water/*.bin', {
	query: '?url&no-inline',
	import: 'default',
	eager: true
});
const grown = import.meta.glob<string>('../assets/green/*.bin', {
	query: '?url&no-inline',
	import: 'default',
	eager: true
});

/** What is moulded of stone, a folder for each set: the famous buildings, and what stands by the
 * rivers. */
const moulded = import.meta.glob<string>('../assets/tiles/stone/*/*.bin', {
	query: '?url&no-inline',
	import: 'default',
	eager: true
});
const stone: Record<string, Record<string, string>> = {};
for (const [file, url] of Object.entries(moulded)) {
	const [set, name] = file
		.replace(/\.bin$/, '')
		.split('/')
		.slice(-2) as [string, string];
	stone[set] ??= {};
	stone[set][name] = url;
}

export const files = {
	...{ buildings, early, ground, lake, lines, props, streets, terrain, under, water },
	kept,
	stations,
	tiles: {
		...{ houses: named(cut), ground: named(paved), water: named(rivers), green: named(grown) },
		...{ stone, street, worker: builder }
	},
	modules
};
