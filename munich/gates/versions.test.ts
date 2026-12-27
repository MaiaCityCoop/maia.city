// Kept versions stay as they were, and a shot can only ask for one that is there.
import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Glob } from 'bun';
import { mixesOf, stateAt } from '../film/screen';
import { SERIES } from '../film/series';
import type { Mix, Shot } from '../film/types';
import { DATA, KEPT } from '../versions';
import lock from '../versions/lock.json';

const HERE = new URL('../versions/', import.meta.url).pathname;
const shots = SERIES.flatMap((e) => e.shots);

test('no kept file was changed, lost or added on the side', () => {
	const found = ['*/*/src/**/*', 'data/*'].flatMap((p) => [...new Glob(p).scanSync(HERE)]);
	expect(found.sort()).toEqual(Object.keys(lock).sort());
	const changed = Object.entries(lock).filter(
		([path, mark]) =>
			createHash('sha256')
				.update(readFileSync(HERE + path))
				.digest('hex') !== mark
	);
	expect(changed.map(([path]) => path)).toEqual([]);
});

test('every version finds its map data, and the app serves all of it', () => {
	const served = readFileSync(new URL('../ui/files.ts', import.meta.url), 'utf8');
	expect(DATA.length).toBeGreaterThan(0);
	for (const name of DATA) {
		expect([name, `data/${name}.bin` in lock]).toEqual([name, true]);
		expect([name, served.includes(`'${name}':`)]).toEqual([name, true]);
	}
});

test('a shot names only versions that are kept', () => {
	const unknown = shots.flatMap((shot) =>
		mixesOf(shot).flatMap((mix) =>
			(Object.entries(mix) as [keyof Mix, string][])
				.filter(([part, name]) => name !== 'newest' && !KEPT[part]?.[name])
				.map(([part, name]) => `${shot.id}: ${part}/${name}`)
		)
	);
	expect(unknown).toEqual([]);
});

test('a change wipes across and then stays, and keeps what it does not name', () => {
	const shot = {
		layers: ['map', 'blocks'],
		mix: { map: 'first', blocks: 'torn' },
		changes: [
			{ at: 4, wipe: 2, mix: { blocks: 'plain' } },
			{ at: 9, layers: ['map'] }
		]
	} as unknown as Shot;
	expect(stateAt(shot, 3.9).next).toBeUndefined();
	const half = stateAt(shot, 5);
	expect([half.share, half.now.mix.blocks, half.next?.mix.blocks]).toEqual([0.5, 'torn', 'plain']);
	expect(stateAt(shot, 6).now.mix).toEqual({ map: 'first', blocks: 'plain' });
	expect(stateAt(shot, 9).now).toEqual({ layers: ['map'], mix: { map: 'first', blocks: 'plain' } });
});
