// Who builds beside the page: one worker for all parts of the city that stream, so that a phone pays
// for one more script and one more heap and not for ten. A part that moves over adds its line here;
// what it names may use no page, no clock and no renderer.
import { Sculptor } from '../places/sculptor';
import { Mason } from './houses/mason';

export const builders = () => ({
	houses: new Mason(),
	places: new Sculptor()
});
export type Builders = ReturnType<typeof builders>;
