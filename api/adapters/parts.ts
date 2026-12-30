// A large file into S3 in parts. All but the last are at least 5 MB, as S3 wants it.
import {
	AbortMultipartUploadCommand,
	CompleteMultipartUploadCommand,
	CreateMultipartUploadCommand,
	UploadPartCommand,
	type S3Client
} from '@aws-sdk/client-s3';

export async function putParts(
	s3: Pick<S3Client, 'send'>,
	at: { Bucket: string; Key: string },
	parts: AsyncIterable<Uint8Array>,
	contentType: string
): Promise<void> {
	const { UploadId } = await s3.send(
		new CreateMultipartUploadCommand({ ...at, ContentType: contentType })
	);
	try {
		const done: { ETag?: string; PartNumber: number }[] = [];
		for await (const Body of parts) {
			const PartNumber = done.length + 1;
			const { ETag } = await s3.send(
				new UploadPartCommand({ ...at, UploadId, PartNumber, Body, ContentLength: Body.length })
			);
			done.push({ ETag, PartNumber });
		}
		const MultipartUpload = { Parts: done };
		await s3.send(new CompleteMultipartUploadCommand({ ...at, UploadId, MultipartUpload }));
	} catch (e) {
		// What broke is told, also when clearing up breaks too.
		await s3.send(new AbortMultipartUploadCommand({ ...at, UploadId })).catch(() => {});
		throw e;
	}
}
