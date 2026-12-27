// The crowds beside the streets' walkers: who sits, dogs, the yards, the lake, the northern Isar
// walk. Everybody against everything fixed and against each other. The limits are today's numbers;
// they may only go down, and the goal of every one is zero.
import { expect, test } from 'bun:test';
import { CROWDS, met } from './solid/crowds';
import { type Fault, hold } from './solid/lists';

test('whoever sits, plays or strolls elsewhere stands in nothing and in nobody', () => {
	const [fixed, each]: [Fault[], Fault[]] = [[], []];
	const said = CROWDS().map((crowd) => {
		const own = met(crowd);
		expect(own.about, crowd.name).toBeGreaterThan(30);
		fixed.push(...own.fixed);
		each.push(...own.each);
		return `${crowd.name}: ${own.about} people, ${own.fixed.length} in something, ${own.each.length} in each other${own.indoors ? `, ${own.indoors} times behind their own door` : ''}`;
	});
	const counted = `30 s at 13 and 18 o'clock in summer, every second. ${said.join('. ')}.`;
	hold(['crowds in something fixed', fixed, counted], ['crowds in each other', each, counted]);
}, 200000);
