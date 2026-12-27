// The repository's own list of modules: only what stands here, with the fingerprint that stands in
// its manifest, is ever started. A new game is one line here and one in files.ts.
import bell from '../games/bell/manifest.json';
import chess from '../games/giant-chess/manifest.json';
import kit from '../games/kit/manifest.json';
import football from '../games/rooftop-football/manifest.json';
import tennis from '../games/table-tennis/manifest.json';
import type { Manifest } from './door/contract';

/** The examples: they load in tools and gates, and stand nowhere in the city. */
export const EXAMPLES = [bell, kit] as unknown as Manifest[];
/** The games of the city. */
export const GAMES = [tennis, football, chess] as unknown as Manifest[];

/** Whether games have worn a spot of the city so much that no herb and no bush grows there. */
export const worn = (x: number, z: number): boolean =>
	GAMES.some(({ place: { at, bare = 0 } }) => Math.hypot(x - at[0], z - at[1]) < bare);
