// I-232: images an admin sends to avenMAIA. Each is a blob already stored with blob.put; it is
// kept as an artifact of kind image, named on the message row, and read by the model as a data:
// URL in the turn it was sent only. Later turns carry a short note in its place.
import { attach } from './artifacts';
import { OpError, type OpContext } from './registry';

/** At most this many images a message. */
export const MAX_IMAGES = 4;
/** The image types the chat takes. */
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

/** An image as the message row keeps it. */
export type ImageRef = { artifact: string; hash: string; content_type: string };

/** Each hash a stored image of a type the chat takes, else bad_image; nothing is written. */
export async function checkImages(ctx: OpContext, hashes: string[]) {
	if (!hashes.length) return [];
	const rows = await ctx.db.query<{ hash: string; content_type: string }>(
		'SELECT hash, content_type FROM blob WHERE hash = ANY($1::text[])',
		[hashes]
	);
	const typeOf = new Map(rows.map((r) => [r.hash, r.content_type]));
	return hashes.map((hash) => {
		const type = typeOf.get(hash);
		if (!type || !IMAGE_TYPES.includes(type))
			throw new OpError(
				400,
				`bad_image: ${hash.slice(0, 12)} is not a stored png, jpeg, webp or gif`
			);
		return { hash, content_type: type };
	});
}

/** Keeps each checked image as an artifact (kind image), returning what the message row names. */
export async function keepImages(
	ctx: OpContext,
	images: { hash: string; content_type: string }[]
): Promise<ImageRef[]> {
	const kept: ImageRef[] = [];
	// One artifact an image, at most MAX_IMAGES, in order: the same path as artifact.add.
	for (const [n, img] of images.entries()) {
		const { id } = await attach(ctx, null, {
			kind: 'image',
			title: `Image ${n + 1} sent to avenMAIA`,
			note: 'Sent to avenMAIA in the chat.',
			blob_hash: img.hash
		});
		kept.push({ artifact: id, ...img });
	}
	return kept;
}

/** The images as data: URLs for the model, read from our file store (never a link it fetches). */
export async function dataUrls(ctx: OpContext, images: ImageRef[]) {
	const bytes = await Promise.all(images.map((i) => ctx.files.get(`blobs/${i.hash}`)));
	return images.map((img, n) => {
		const b = bytes[n];
		if (!b) throw new OpError(400, `bad_image: ${img.hash.slice(0, 12)} has no stored bytes`);
		return `data:${img.content_type};base64,${Buffer.from(b).toString('base64')}`;
	});
}

/** What a later turn says in place of the images it no longer carries. */
export const imageNote = (n: number) =>
	n ? `\n\n[${n} image${n === 1 ? '' : 's'} sent with this message]` : '';
