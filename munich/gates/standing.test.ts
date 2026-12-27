// Every single thing of the city, not a sample: does it stand on the ground, alone in its place and
// on ground that suits it? Each check counts its faults, names the ten worst places, and holds the
// count against gates/standing/limits.json. A limit may only go down. Bodies with holes, the green
// and real measures have files of their own beside the helpers in gates/standing.
import { expect, test } from 'bun:test';
import { hold } from './standing/faults';
import { crossing, feet, hanging, missing, openWalls } from './standing/houses';
import { roofs } from './standing/roofs';
import { doubled, through } from './standing/streets';
import * as things from './standing/things';
import { land, stood, told } from './standing/town';

test('every house stands on the ground', () => {
	const { floating, sunk } = feet();
	hold('houses that float', floating);
	hold('houses sunk by more than a storey', sunk);
	hold('parts of houses that nothing carries', hanging());
});

test('no house stands in another one', () => {
	const { strangers, parts } = crossing();
	hold('houses in houses', strangers, '');
	hold('parts of one house in each other', parts, '');
	hold('plain bodies inside a model', doubled());
});

test('every named house of the map is there', () => hold('named houses missing', missing(), ''));

test('no wall has a hole', () => hold('holes in walls', openWalls(), ''));

test('every roof is whole, faces up and ends at its house', () => {
	const { bare, down, far } = roofs();
	hold('roofs with holes', bare, '');
	hold('roofs turned inside out', down, '');
	hold('roofs that reach over their house', far);
});

test('no street runs through a house', () => hold('streets through houses', through()));

test('trees and shrubs have earth under them and nothing around them', () => {
	const [trees, shrubs] = [things.treesPlaced(), things.shrubsPlaced()];
	hold('trees in walls', trees.wall);
	hold('trees on roads', trees.road);
	hold('trees in water', trees.water);
	hold('shrubs in walls', shrubs.wall);
	hold('shrubs on roads', shrubs.road);
	hold('shrubs in water', shrubs.water);
	hold('beds without earth', things.bedsPlaced(), 'of 1');
});

test('street furniture keeps out of walls, roads, water and each other', () => {
	const { wall, road, water, each } = things.furniturePlaced();
	hold('furniture in walls', wall);
	hold('furniture on roads', road);
	hold('furniture in water', water);
	hold('furniture in furniture', each);
});

test('everything stands where people stand: on bridges and on the hill too', () => {
	const trees = things.trees().map((t) => ({ ...t, what: t.kind }));
	const goods = things.furniture().map((t) => ({ x: t.x, z: t.z, what: t.kind }));
	hold('trees off the ground', things.feet(trees, told(), stood()));
	hold('furniture off the ground', things.feet(goods, told(), stood()));
	const plain = [...trees, ...goods].filter((t) => !Number.isFinite(land()(t.x, t.z)));
	expect(plain).toEqual([]);
});
