// The inside of a tram section or a bus, made from the same table that says where its doors and
// seats are, so what one sees is what one can sit on. Two geometries: all that is solid, and the
// panes one looks through; the panes of the windows themselves are move/glass.ts.
import type { BufferGeometry } from 'three';
import { Form } from '../../under/form';
import type { Cabin } from '../ride';
import { doors } from './doors';
import { ends } from './ends';
import { seats } from './seats';
import { outer } from './outer';
import { shell } from './shell';
import type { Plan } from './stuff';
import { things } from './things';

export { SILL, TOP } from './shell';

/** Where the models of the traffic have their posts: metres behind the front, and from post to post. */
const POSTS = { bus: [2.1, 1.42], tram: [1.1, 1.36], face: [2.5, 1.36] } as const;

export function planOf(cabin: Cabin): Plan {
	const { up, ceiling, back, front } = cabin.floor;
	const bus = !cabin.open.front && !cabin.open.back;
	const [first, step] = POSTS[bus ? 'bus' : cabin.open.front && cabin.open.back ? 'tram' : 'face'];
	const posts: number[] = [];
	for (let u = first; u < cabin.length - 0.5; u += step) {
		const z = cabin.length / 2 - u + 0.03;
		posts.push(!bus && !cabin.open.back ? -z : z);
	}
	const wall = cabin.width / 2 - 0.075;
	return {
		...{ cabin, bus, up, top: ceiling, wall, pane: cabin.width / 2 - 0.045 },
		...{ back, front, posts: posts.sort((a, b) => a - b) },
		...{ body: new Form(), glass: new Form() }
	};
}

export type Room = { body: BufferGeometry; glass: BufferGeometry; triangles: number };

export function roomOf(cabin: Cabin): Room {
	const p = planOf(cabin);
	shell(p);
	ends(p);
	seats(p);
	doors(p);
	things(p);
	outer(p);
	const triangles = p.body.triangles + p.glass.triangles;
	return { body: p.body.build(), glass: p.glass.build(), triangles };
}
