// Who builds beside the page: one worker for all parts of the city that stream, so that a phone pays
// for one more script and one more heap and not for ten. A part that moves over adds its line here;
// what it names may use no page, no clock and no renderer.
import { Grower } from '../eisbach/grower';
import { Sculptor } from '../sculptor';
import { Gardener } from './green/gardener';
import { Paver } from './ground/paver';
import { Mason } from './houses/mason';
import { Carver } from './stone/carver';
import { Pourer } from './water/pour';

export const builders = () => ({
	houses: new Mason(),
	wave: new Grower(),
	green: new Gardener(),
	ground: new Paver(),
	water: new Pourer(),
	stone: new Carver(),
	places: new Sculptor()
});
export type Builders = ReturnType<typeof builders>;
