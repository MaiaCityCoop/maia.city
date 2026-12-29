import { expect, test } from 'bun:test';
import { kernelFiles } from '../src/lib/engine/files';

test('another kernel has another address, so that no browser keeps the old one for a new page', () => {
	const [old, now] = [kernelFiles('/', 'aaaa'), kernelFiles('/', 'bbbb')];
	expect(old.script).not.toBe(now.script);
	expect(old.wasm).not.toBe(now.wasm);
	expect(now).toEqual({
		script: '/engine/kernel.js?made=bbbb',
		wasm: '/engine/kernel_bg.wasm?made=bbbb'
	});
});

test('the site may lie in a folder', () => {
	expect(kernelFiles('/maia/next/', 'c').script).toBe('/maia/next/engine/kernel.js?made=c');
});
