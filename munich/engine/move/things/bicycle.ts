// The city's bicycle of the traffic without its rider, and with no more of the rider than one sees
// of oneself: forearms, hands and the legs on the pedals.
import type { BufferGeometry } from 'three';
import { bike } from '../../traffic/models/bikes';
import { MOTION, STUFF } from '../../traffic/models/shape';
import { only } from './only';

const PERSON: readonly number[] = [STUFF.skin, STUFF.shirt, STUFF.trousers, STUFF.helmet];

const leg = (motion: number) => motion >= MOTION.thighL && motion <= MOTION.shinR;

export const alone = (kind: 'bike' | 'cargo', fine: 0 | 1 | 2): BufferGeometry =>
	only(bike(kind, fine).build(70), (stuff, motion) => !PERSON.includes(stuff) && !leg(motion));

/** Where the hands and forearms begin, ahead of the bike's middle. */
const ARMS = { bike: 0.09, cargo: -0.3 } as const;
export const fromSaddle = (kind: 'bike' | 'cargo'): BufferGeometry =>
	only(
		bike(kind, 0).build(70),
		(stuff, motion, z) => !PERSON.includes(stuff) || leg(motion) || z > ARMS[kind]
	);
export const ridden = (kind: 'bike' | 'cargo', fine: 0 | 1): BufferGeometry =>
	bike(kind, fine).build(70);
