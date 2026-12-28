// Before every gate (bun test --preload): people have the body the city shows, or the one asked for
// with PEOPLE=measured or PEOPLE=grown. Without it the measured ones would have no file. A gate that
// names another body gets it for itself alone (own.ts).
import { ownModels } from './own';

async function show(): Promise<void> {
	const { bodyShown, showBody } = await import('../../engine/people/measured/switch');
	const { PEOPLE } = process.env;
	if (PEOPLE === 'measured' || PEOPLE === 'grown') showBody(PEOPLE);
	if (bodyShown() === 'measured') (await import('./give')).give();
}
await show();
ownModels(show);
