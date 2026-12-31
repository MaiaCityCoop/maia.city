// live and next: Neon Postgres, Neon Realtime, Neon Object Storage.
import pg from 'pg';
import { createRealtime, rawSql } from '@neon/realtime/server';
import {
	DeleteObjectsCommand,
	GetObjectCommand,
	PutObjectCommand,
	S3Client
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Adapters } from './types';
import { putParts } from './parts';
import { pgDatabase } from './pg';
import { inlineViews, VIEWS_SQL, type View } from './views';

export function neonAdapters(databaseUrl: string, bucket: string, secret: string): Adapters {
	if (!secret) throw new Error('Neon Realtime needs its sealing secret');
	const realtime = createRealtime({
		secret,
		db: new URL(databaseUrl).pathname.slice(1) || 'neondb'
	});
	const s3 = new S3Client({ forcePathStyle: true });

	const db = pgDatabase(new pg.Pool({ connectionString: databaseUrl, max: 5 }));
	// A release migrates before its API starts, so the definitions hold for this process.
	let views: Promise<View[]> | undefined;
	const readViews = () =>
		(views ??= db.query<View>(VIEWS_SQL).catch((e) => {
			views = undefined;
			throw e;
		}));

	return {
		db,
		live: {
			expose: async ({ sql, params }) => ({
				kind: 'neon',
				sealed: await realtime.seal({
					query: rawSql(inlineViews(sql, await readViews()), params as never[])
				})
			})
		},
		files: {
			put: async (key, body, contentType) => {
				await s3.send(
					new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType })
				);
			},
			putParts: (key, parts, type) => putParts(s3, { Bucket: bucket, Key: key }, parts, type),
			get: async (key) => {
				try {
					const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
					return res.Body ? await res.Body.transformToByteArray() : null;
				} catch (e) {
					if ((e as { name?: string }).name === 'NoSuchKey') return null;
					throw e;
				}
			},
			remove: async (keys) => {
				if (!keys.length) return;
				const Delete = { Objects: keys.map((Key) => ({ Key })), Quiet: true };
				const { Errors = [] } = await s3.send(new DeleteObjectsCommand({ Bucket: bucket, Delete }));
				if (Errors.length)
					throw new Error(`the storage kept ${Errors.length} files: ${Errors[0].Code}`);
			},
			downloadUrl: (key, expiresIn) =>
				getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn })
		}
	};
}
