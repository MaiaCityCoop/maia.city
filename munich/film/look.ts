// A free look at the city for whoever is building a part of it.
//
//   bun munich/film/look.ts <outDir> <width> <look> [...]
//
// A look is name:x,z,zoom,yaw[,tilt]:hour:season:weather[:layers][:second]
//   x, z    metres east and south of Marienplatz       zoom   0 street, 0.45 rooftops, 1 whole city
//   yaw     degrees, 0 north, 90 east                  tilt   degrees up from the zoom's own angle
//   layers  comma list of map,blocks,trees,facades,weather,traffic,people,rooms (default: all)
import { mkdirSync } from 'node:fs';
import { openStage } from './browser';
import type { Layer, Season, Weather } from './types';

const ALL = 'map,blocks,trees,facades,weather,traffic,people,rooms';
const [out = '.', wide = '1280', ...looks] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const stage = await openStage(Number(wide));
for (const item of looks) {
	const [name, at, hour, season, weather, layers, second] = item.split(':');
	const [x = 0, z = 0, zoom = 0.5, yaw = 0, tilt = 0] = (at ?? '').split(',').map(Number);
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
