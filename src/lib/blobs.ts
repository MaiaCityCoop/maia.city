// A stored file's address, asked of live (blob.url), and opening it in a new tab: shared by the
// artifact chip and the artifact view.
import { op } from './data.svelte';

/** Its address for so many seconds, and how large it is. */
export const blobLink = (hash: string, seconds?: number) =>
	op<{ url: string; size: number }>('blob.url', { hash, seconds });
export const blobUrl = async (hash: string) => (await blobLink(hash)).url;

export const openBlob = async (hash: string) =>
	window.open(await blobUrl(hash), '_blank', 'noopener');
