// Bytes stored by their BLAKE3 hash, once (blob.put, gate sources, thumbnails).
import { blake3 } from '@noble/hashes/blake3.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { OpError, type OpContext } from './registry';

export const MAX_BLOB = 5 * 1024 * 1024;

export function blobHash(bytes: Uint8Array) {
	return bytesToHex(blake3(bytes));
}

/** Stores bytes by their BLAKE3 hash (once) and returns the hash. */
export async function storeBlob(
	ctx: OpContext,
	bytes: Uint8Array,
	contentType: string,
	most = MAX_BLOB
) {
	if (bytes.length > most) throw new OpError(400, 'too_large');
	const hash = blobHash(bytes);
	const [known] = await ctx.db.query('SELECT 1 FROM blob WHERE hash = $1', [hash]);
	if (!known) await ctx.files.put(`blobs/${hash}`, bytes, contentType);
	await ctx.db.query(
		`INSERT INTO blob (hash, size, content_type, created_by) VALUES ($1, $2, $3, $4)
		 ON CONFLICT (hash) DO NOTHING`,
		[hash, bytes.length, contentType, ctx.user.id]
	);
	return hash;
}
