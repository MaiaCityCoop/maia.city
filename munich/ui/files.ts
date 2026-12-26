// The baked map as the app's bundler serves it. The stand-alone page names its own copies.
import buildings from '../assets/buildings.bin?url';
import ground from '../assets/ground.bin?url';
import props from '../assets/props.bin?url';
import streets from '../assets/streets.bin?url';
import terrain from '../assets/terrain.bin?url';

export const files = { buildings, ground, props, streets, terrain };
