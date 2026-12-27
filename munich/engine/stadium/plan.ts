// The football stadium on Grünwalder Straße in Giesing as numbers: the shared contract of everybody
// who builds a part of it. No three.js here, so gates and a walker without a picture can ask it too.
//
// Sources: the open map (corners of the pitch, outlines of all stands, the four masts, the fences
// between the blocks), the city's study of 2019 (8,800 stand in the west, 1,546 in the east, 500
// beside the main stand; 4,503 sit in the long stand, 1,250 in the main one), the stadium's own
// pages (main stand of 12 rows, grey seats since 2013, masts of 52 m, scoreboard of 6.3 by 3 m);
// nothing else: no photograph could be opened when this was written. So these are ESTIMATED and the
// first things to correct beside a picture: treads and rises (they fit the outlines, the numbers
// of people and the fence that hides rows 1 to 5), stairs, mouths and concourse of the west curve,
// both roofs with beams and columns, the gallery, heads of the masts, gates, huts, benches, colours
// and the height of the grass over Marienplatz.
//
//   frame.ts    the stadium's own metres, the pitch
//   barriers.ts rails between standing people
//   edge.ts     the front line of a stand, straight or bent, and spots along it
//   rows.ts     what a stand is, and how rows, gangways and mouths follow from its numbers
//   stands.ts   the five stands; west.ts holds the curve
//   places.ts   every place of a spectator, from its stand, row and number
//   things.ts   masts, scoreboard, roofs, shirts, colours
//   ground.ts   forecourt, outer walls, gates, huts, benches, tunnel
//   walk.ts     floors, walls, the way from the pavement to a seat
export * from './plan/barriers';
export * from './plan/edge';
export * from './plan/frame';
export * from './plan/ground';
export * from './plan/places';
export * from './plan/rows';
export * from './plan/stands';
export * from './plan/things';
export * from './plan/walk';
export { PASSAGE, WEST } from './plan/west';
