// Everything in the city can be exchanged: a plug keeps its slot's promise or does not stand, the
// narrowest choice wins, and whatever goes wrong, something stands. The tests lie beside the plugs,
// one file for each question, and run from here.
import { expect, test } from 'bun:test';
import { mixesOf } from '../film/screen';
import { SERIES } from '../film/series';
import { all } from '../plugs/gate/kit';
import '../plugs/gate/files';
import '../plugs/gate/mixes';
import '../plugs/gate/parts';
import '../plugs/gate/shaders';

test('a shot of the series names only plugs that are here', () => {
	const mixes = SERIES.flatMap((e) => e.shots.flatMap((shot) => mixesOf(shot)));
	const named = mixes.flatMap((mix) => Object.entries(mix).filter(([slot]) => slot.includes('.')));
	expect(named.filter(([slot, name]) => !(`${slot}/${name}.json` in all))).toEqual([]);
});
