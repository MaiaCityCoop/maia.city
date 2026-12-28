// What the browser runs beside the city to make the models of measured people: three times the work
// of the grown ones, and none of it on the thread that draws. aside.ts starts it. It dresses the
// water, the fair and the stadium too, so it lies above them all and not with the people.
import './people/measured/only';
import { sleeves } from './lake/sleeves';
import { FanWardrobe } from './stadium/crowd/things';
import { FairWardrobe } from './wiesn/crowd/clothes';
import { Folded, type Sent } from './people/folded';
import { Library, type Packed } from './people/library';
import { listen } from './people/made';
import { Wardrobe } from './people/wardrobe';
import type { PeopleFile } from './people/measured/file';
import { usePeople } from './people/measured';

/** One model; or that the city's wardrobe is complete; or that nothing more will come. */
export type Word = [name: string, model: Sent] | 'dressed' | 'done';

const scope = globalThis as unknown as {
	postMessage(word: Word): void;
	onmessage: ((e: { data: PeopleFile }) => void) | null;
};
const sent = (model: Packed): Sent =>
	(model instanceof Folded ? model : new Folded(model.triangles, model.data)).sent;

scope.onmessage = ({ data }) => {
	usePeople(data);
	listen((name, model) => scope.postMessage([name, sent(model)]));
	new Wardrobe(new Library());
	scope.postMessage('dressed');
	// What is only worn by the water, at the fair and in the stadium comes after.
	sleeves();
	new FairWardrobe(new Library());
	new FanWardrobe(new Library());
	scope.postMessage('done');
};
