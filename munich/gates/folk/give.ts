// Hands assets/people.bin to the measured body, as the city does when it opens.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { givePeople } from '../../engine/people/measured';

export function give(): void {
	const b = gunzipSync(readFileSync(new URL('../../assets/people.bin', import.meta.url)));
	givePeople(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
}
