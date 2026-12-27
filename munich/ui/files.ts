// The baked map as the app's bundler serves it. The stand-alone page names its own copies.
import buildings from '../assets/buildings.bin?url';
import ground from '../assets/ground.bin?url';
import lake from '../assets/lake.bin?url';
import props from '../assets/props.bin?url';
import streets from '../assets/streets.bin?url';
import terrain from '../assets/terrain.bin?url';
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

export const files = { buildings, ground, lake, props, streets, terrain, water, kept };
