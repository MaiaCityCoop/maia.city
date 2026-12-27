// A free look at the city for whoever is building a part of it.
//
//   bun munich/film/look.ts <outDir> <width> <look> [...]
//
// A look is name:x,z,zoom,yaw[,tilt]:hour:season:weather[:layers][:second]
//   x, z    metres east and south of Marienplatz       zoom   0 street, 0.45 rooftops, 1 whole city
//   yaw     degrees, 0 north, 90 east                  tilt   degrees up from the zoom's own angle
//           at 0 a place inside a house gives way to the nearest one out of doors
//   layers  comma list of map,blocks,trees,facades,weather,traffic,people,rooms (default: all)
import { mkdirSync } from 'node:fs';
import { Walls } from '../city/outlines';
import { outlines } from '../gates/read';
import { afoot } from './afoot';
import { openStage } from './browser';
import type { Layer, Season, Weather } from './types';

/** The middle of the Kleinhesseloher See, metres east and south. */
const LAKE = [1537, -2448] as const;
const ALL = 'map,blocks,trees,facades,weather,traffic,people,rooms';
const [out = '.', wide = '1280', ...looks] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
/** The lake is worth building only for whoever stands near it or looks from high above. */
const sees = (look: string): boolean => {
	const [x = 0, z = 0, zoom = 0.5] = (look.split(':')[1] ?? '').split(',').map(Number);
	return zoom > 0.4 || Math.hypot(x - LAKE[0], z - LAKE[1]) < 1600;
};
const wanted = new Set(looks.flatMap((l) => (l.split(':')[5] || ALL).split(',')));
const unseen = (ALL.split(',') as Layer[]).filter((layer) => !wanted.has(layer));
const stage = await openStage(Number(wide), { lake: looks.some(sees), unseen });
const walls = new Walls(outlines().list);
for (const item of looks) {
	const [name, at, hour, season, weather, layers, second] = item.split(':');
	const [atX = 0, atZ = 0, zoom = 0.5, yaw = 0, tilt = 0] = (at ?? '').split(',').map(Number);
	const [x, z] = zoom > 0 ? [atX, atZ] : afoot(walls, atX, atZ);
	if (x !== atX || z !== atZ)
		console.log(`${name}: inside a house, so taken from ${x.toFixed(1)},${z.toFixed(1)}`);
	const start = performance.now();
	const stats = await stage.look(
		{ x, z, zoom, yaw: (yaw * Math.PI) / 180, tilt: (tilt * Math.PI) / 180 },
		{ hour: Number(hour), season: season as Season, weather: weather as Weather },
		(layers || ALL).split(',') as Layer[],
		Number(second || 5)
	);
	await stage.save(`${out}/${name}.jpg`);
	console.log(
		`${out}/${name}.jpg ${JSON.stringify(stats)} ${Math.round(performance.now() - start)} ms`
	);
}
await stage.close();
