// Which components are still this person's drafts: a screen kept from before says what was a draft
// when it was shown, and it may have been shared since.
import { op } from '../data.svelte';

type Draft = { id: string; at: string };
let mine = $state.raw<Draft[]>([]);

export const drafts = {
	has: (id: string, at: string) => mine.some((d) => d.id === id && d.at === at)
};
export async function readDrafts() {
	mine = await op<Draft[]>('face.drafts');
}
/** A draft is good: everyone may use it from now on. */
export async function approve(id: string, at: string) {
	await op('face.approve', { id, at });
	await readDrafts();
}
