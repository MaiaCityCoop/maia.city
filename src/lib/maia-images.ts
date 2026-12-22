// Images for avenMAIA. The chat stores each one with blob.put (the one blob path) and
// sends maia.chat the hashes; the preview is the image's own data: URL, so nothing is revoked.
import { op } from './data.svelte';

/** What the file picker offers: the types maia.chat takes. */
export const IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif';
/** At most this many images a message, as maia.chat takes. */
export const MAX_IMAGES = 4;
/** blob.put's limit. */
const MAX_BYTES = 5 * 1024 * 1024;

/** An image attached to the message being written, or shown in the log. */
export type Attached = { hash: string; src?: string };

const asDataUrl = (file: File) =>
	new Promise<string>((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(reader.error ?? new Error('unreadable'));
		reader.readAsDataURL(file);
	});

/**
 * Stores the image files among `files` (up to the room left), in order. Throws with a sentence
 * the chat can show when a file is too large or not a type she takes.
 */
export async function attachImages(files: Iterable<File>, already: number): Promise<Attached[]> {
	const picked = [...files].slice(0, Math.max(0, MAX_IMAGES - already));
	const out: Attached[] = [];
	for (const file of picked) {
		if (!IMAGE_ACCEPT.split(',').includes(file.type))
			throw new Error('avenMAIA takes png, jpeg, webp or gif images.');
		if (file.size > MAX_BYTES) throw new Error('Images can be up to 5 MB.');
		const src = await asDataUrl(file);
		const base64 = src.slice(src.indexOf(',') + 1);
		const { hash } = await op<{ hash: string }>('blob.put', { base64, contentType: file.type });
		out.push({ hash, src });
	}
	return out;
}

/** The images with `files` added, or as they were with the sentence to show when one failed. */
export async function addImages(images: Attached[], files: Iterable<File>) {
	try {
		return { images: [...images, ...(await attachImages(files, images.length))], error: null };
	} catch (e) {
		const said = e instanceof Error && e.name === 'Error' ? e.message : 'The image was not stored.';
		return { images, error: said };
	}
}
