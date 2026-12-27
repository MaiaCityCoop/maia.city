// Colours of the bridge. They are a guess from descriptions: no photograph was at hand to measure.
import type { Stuff } from '../kit/form';

const IRON = 0x6f7a72;
export const PLATE: Stuff = { kind: 'iron', colour: IRON, rough: 0.55, rivets: 1 };
export const PLATE2: Stuff = { kind: 'iron', colour: IRON, rough: 0.55, rivets: 2 };
export const BAR: Stuff = { kind: 'iron', colour: IRON, rough: 0.55 };
export const DARK: Stuff = { kind: 'iron', colour: 0x4b5049, rough: 0.7, rivets: 1 };
export const RAILING: Stuff = { kind: 'iron', colour: 0x5d6760, rough: 0.5 };
export const STONE: Stuff = { kind: 'stone', colour: 0x9c9079, rough: 0.92 };
export const CAP: Stuff = { kind: 'concrete', colour: 0xa49b89, rough: 0.9 };
export const CONCRETE: Stuff = { kind: 'concrete', colour: 0x9a968b, rough: 0.9 };
export const ASPHALT: Stuff = { kind: 'asphalt', colour: 0x56575a, rough: 0.92 };
export const PAVING: Stuff = { kind: 'paving', colour: 0x6b6a67, rough: 0.92 };
export const KERBSTONE: Stuff = { kind: 'concrete', colour: 0x9d9a93, rough: 0.8 };
export const PAINT: Stuff = { kind: 'plain', colour: 0xc9c9c2, rough: 0.8 };
export const POLE: Stuff = { kind: 'plain', colour: 0x59605c, rough: 0.45 };
export const LIGHT: Stuff = { kind: 'lamp', colour: 0xffd9a0, rough: 0.2 };
