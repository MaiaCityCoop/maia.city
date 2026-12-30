// A large file into S3: every part in its order, and nothing left behind when one breaks.
import { expect, test } from 'bun:test';
import { putParts } from '../api/adapters/parts';

function s3() {
	const sent: { is: string; input: Record<string, unknown> }[] = [];
	const send = async (c: { constructor: { name: string }; input: Record<string, unknown> }) => {
		const is = c.constructor.name.replace('Command', '');
		sent.push({ is, input: c.input });
		return { UploadId: 'u', ETag: `e${c.input.PartNumber}` };
	};
	return { sent, send: send as never };
}
const at = { Bucket: 'b', Key: 'k' };

test('parts are put in their order and finished as one', async () => {
	const { sent, send } = s3();
	const parts = async function* () {
		yield Uint8Array.of(1, 2);
		yield Uint8Array.of(3);
	};
	await putParts({ send }, at, parts(), 'video/mp4');
	const names = ['CreateMultipartUpload', 'UploadPart', 'UploadPart', 'CompleteMultipartUpload'];
	expect(sent.map((s) => s.is)).toEqual(names);
	const Parts = [
		{ ETag: 'e1', PartNumber: 1 },
		{ ETag: 'e2', PartNumber: 2 }
	];
	expect(sent[3].input).toEqual({ ...at, UploadId: 'u', MultipartUpload: { Parts } });
});

test('what breaks off is given up and told', async () => {
	const { sent, send } = s3();
	const parts = async function* () {
		yield Uint8Array.of(1);
		throw new Error('it broke off');
	};
	await expect(putParts({ send }, at, parts(), 'video/mp4')).rejects.toThrow('it broke off');
	expect(sent.at(-1)?.is).toBe('AbortMultipartUpload');
});
