// I-169: one pipeline for every link. plan() picks the adapter and the address a link is kept
// under; extract() reads it through the adapter, fetches its thumbnail and has the model write
// the entry. Nothing here touches the database: artifact.ingest (api/ops/library.ts) dedupes,
// stores the blobs and saves the row. A new platform is one adapter file and one line in ADAPTERS.
import type { Runtime } from '../adapters';
import type { Get } from './net';
import type { Author, Adapter, Source } from './types';
import { web } from './web';
import { writeUp } from './write';
import { youtube } from './youtube';

/** Asked in order; the first that matches reads the link. web matches every link, so it is last. */
export const ADAPTERS: Adapter[] = [youtube, web];

const THUMBNAIL_MAX = 1024 * 1024;
const TITLE_MAX = 200;
const TRACKING = /^(utm_.*|fbclid|gclid|mc_cid|mc_eid|ref_src|si)$/i;

export type Plan = { adapter: Adapter; url: string };

/** The link without its fragment and tracking parameters. */
export function withoutTracking(url: URL): string {
	const u = new URL(url);
	u.hash = '';
	for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
	return u.href;
}

export function plan(address: string): Plan {
	const url = new URL(address);
	const adapter = ADAPTERS.find((a) => a.match(url)) ?? web;
	return { adapter, url: adapter.canonical?.(url) ?? withoutTracking(url) };
}

export type Extracted = {
	kind: Adapter['kind'];
	subtype: string;
	title: string;
	description: string;
	summary: string;
	source: Source | null;
	thumbnail: { bytes: Uint8Array; type: string } | null;
	meta: Record<string, unknown>;
	status: 'ready' | 'partial';
	/** I-189: the accounts the source credits, in order, made the artifact's authors. */
	by: Author[];
};

async function thumbnailOf(url: string | undefined, get: Get) {
	if (!url) return null;
	const got = await get(url, { accept: 'image/*' }).catch(() => null);
	const type = got?.contentType.split(';')[0].trim() ?? '';
	const fits = got && got.status === 200 && got.bytes.length <= THUMBNAIL_MAX;
	return fits && /^image\/(jpeg|png|webp|gif|avif)$/.test(type) ? { bytes: got.bytes, type } : null;
}

const defined = (o: Record<string, unknown>) =>
	Object.fromEntries(
		Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '')
	);

export async function extract({ ports, db }: Runtime, { adapter, url }: Plan): Promise<Extracted> {
	const ctx = { get: ports.get, zernio: ports.publisher, transcriber: ports.transcriber };
	const { metadata, source } = await adapter.read(new URL(url), ctx);
	const [thumbnail, written] = await Promise.all([
		thumbnailOf(metadata.thumbnailUrl, ctx.get),
		writeUp(ports.ai, adapter.kind, metadata, source, db)
	]);
	return {
		kind: adapter.kind,
		subtype: adapter.id,
		title: metadata.title.slice(0, TITLE_MAX),
		description: written.description,
		summary: written.summary,
		source,
		thumbnail,
		meta: defined({
			...metadata.extra,
			author: metadata.author,
			publishedAt: metadata.publishedAt,
			language: source?.language,
			sourceVia: source?.via,
			writtenBy: written.by
		}),
		status: source ? 'ready' : 'partial',
		by: metadata.by ?? []
	};
}
