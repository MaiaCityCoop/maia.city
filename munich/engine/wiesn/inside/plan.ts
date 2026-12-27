// The plan of the festival halls: the one door to this folder's numbers, for whoever builds a hall,
// fills it with guests or walks through it. No three.js in here or behind it.
//
//   hallOf(tent)          everything that stands in it: ribs, aisles, tables, boxes, balconies,
//                         stairs, bandstand, bars, kitchens, lamps and wreaths, solids
//   placesOf(hall)        everybody's place, with the ones that are kept for the walker (free)
//   isThere(place, hour)  who has come by now; merryAt(hour): the share that stands on the benches
//   roundsOf(hall)        closed ways of the waitresses
//   wayIn, wayTo          from the central street through the door, and on to a place
//   floorAt, free         what a foot stands on, what stops a body, in the hall's own metres
//   tentRooms(height, on) the same for all halls in the city's metres, as Part.indoors
//   RIDDEN, WANTED       the rides against the real ones, and places for those still missing
//   toHallField, hallToCity, headingOf  from a hall's metres to the field's and the city's
//
// A hall is built in the frame of its tent: put it where layout.ts puts the tent,
// stand(side * SETBACK, height, tent.b, side > 0 ? Math.PI : 0), and x, y, z fit as they are.
export {
	ceilingAt,
	cityToHall,
	doorsOf,
	hallToCity,
	headingOf,
	hullAt,
	hullCut,
	ofField,
	ribsOf,
	roomOver,
	toHallField
} from './hull';
export { type Measures, type NewName, RIDDEN, WANTED, type Wanted } from './fair';
export { hallOf } from './lay';
export { type Ceiling, type Drape, type Kind, type Lamp, type Look, LOOKS } from './looks';
export * from './measure';
export {
	CHILDREN,
	fullAt,
	isChild,
	isThere,
	KEPT,
	merryAt,
	placesOf,
	roundsOf
} from './seats';
export { luck } from './tables';
export { floorAt, free, overHead, tentAt, tentRooms, wayIn, wayTo } from './walk';
