// The scales inside a real page: they stand there before the page's own script does. A headless
// browser would take the blocks of desktop cards; whoever weighs a phone's page says so.
import { forgetBlocks, type Held, keepBook } from './card';
import { ear } from './ear';
import { type Share, shares } from './parts';

export type Weight = { held: Held; all: number; most: number; parts: Share[] };

const book = keepBook(WebGL2RenderingContext.prototype);
const { target, heard } = ear();

const weigh = (): Weight => {
	const held = book.held();
	const city = heard();
	return {
		held,
		all: held.textures + held.surfaces + held.buffers,
		most: book.most(),
		parts: city ? shares(book, city.scene, city.renderer) : []
	};
};
forgetBlocks();
Object.assign(globalThis, { __THREE_DEVTOOLS__: target, weigh });
