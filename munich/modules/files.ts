// Where the app's bundler puts what a game needs: the worker, QuickJS, and each game's own file.
// None of it is fetched before somebody comes near a game. A new game adds one line here:
//
//   import tennis from '../games/table-tennis/game.js?url&no-inline';
import quickjs from '@jitl/quickjs-wasmfile-release-sync/wasm?url';
import player from './door/worker.ts?worker&url';

export const modules = {
	...{ player, quickjs },
	games: {} as Record<string, string>,
	room: () => import('./play/room')
};
