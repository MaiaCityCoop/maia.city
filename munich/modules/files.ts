// Where the app's bundler puts what a game needs: the worker, QuickJS, and each game's own file.
// None of it is fetched before somebody comes near a game. A new game adds one line here:
//
//   import tennis from '../games/table-tennis/game.script?url&no-inline';
import quickjs from '@jitl/quickjs-wasmfile-release-sync/wasm?url';
import chess from '../games/giant-chess/game.wasm?url&no-inline';
import football from '../games/rooftop-football/game.script?url&no-inline';
import tennis from '../games/table-tennis/game.script?url&no-inline';
import player from './door/worker.ts?worker&url';

export const modules = {
	...{ player, quickjs },
	games: {
		'rooftop-football': football,
		'giant-chess': chess,
		'table-tennis': tennis
	} as Record<string, string>,
	room: () => import('./play/room')
};
