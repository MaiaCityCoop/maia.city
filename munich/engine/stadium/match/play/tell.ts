// Plays the match and writes down what everybody else has to know beforehand: story.ts. Run it
// after every change to the game:
//
//   bun munich/engine/stadium/match/play/tell.ts
import { END } from '../clock';
import { played, SEED } from './tape';

const STEP = 5;
const tape = played(SEED);
const story = tape.told
	.filter((t) => t.kind !== 'newball')
	.map((t) => {
		const [at, x, z] = [t.at, t.x, t.z].map((v) => Math.round(v! * 10) / 10 + 0);
		return `\t[${at}, '${t.kind}', ${t.side}, ${x}, ${z}]`;
	});

/** How far play is up the pitch for light blue, with a goal in sight counting more. */
const ball = { x: 0, y: 0, z: 0 };
let tide = '';
for (let second = 0; second <= END; second += STEP) {
	let sum = 0;
	for (let k = 0; k < STEP; k++) sum += tape.ballAt(second + k, ball).x / STEP;
	const way = second < END / 2 + 450 ? 1 : -1;
	const far = Math.max(Math.min((sum * way) / 50, 1), -1);
	tide += Math.round(17 + 17 * Math.sign(far) * Math.abs(far) ** 1.25).toString(36);
}
const rows = tide.match(/.{1,92}/g)!.map((row) => `\t\t'${row}'`);
const text = `// Written by play/tell.ts from the simulation; do not edit.
/** Second, kind, side (0 home, 1 guest), x, z. */
export const STORY: readonly (readonly [number, string, 0 | 1, number, number])[] = [
${story.join(',\n')}
];
export const TIDE_STEP = ${STEP};
/** Where play is, every five seconds: below h towards the light blue goal, above it the red one. */
export const TIDE =
${rows.join(' +\n').replace(/^\t/, '').replace(/\n\t/g, '\n')};
`;
await Bun.write(new URL('../story.ts', import.meta.url), text);
console.log(
	story.length,
	'events',
	tape.told.filter((t) => t.kind === 'goal')
);
