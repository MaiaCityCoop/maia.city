// What the city wears: surfaces grown by code, never the photographs they were measured against.
import { afterEach, expect, test } from 'bun:test';
import type { WebGLRenderer } from 'three';
import { loadPhotos } from '../engine/materials';
import { servable } from '../film/browser';

const real = globalThis.fetch;
afterEach(() => {
	globalThis.fetch = real;
});

test('the city asks for the grown surfaces and for nothing else', async () => {
	const asked: string[] = [];
	globalThis.fetch = (async (url: string) => {
		asked.push(String(url));
		return new Response('', { status: 404 });
	}) as unknown as typeof fetch;
	const card = {
		extensions: { has: () => false },
		capabilities: { getMaxAnisotropy: () => 1 }
	} as unknown as WebGLRenderer;
	await loadPhotos(card);
	expect(asked.map((url) => url.split('/assets/')[1])).toEqual(['materials/grown.bin']);
});

test('the film camera finds the surfaces in their own folder', () => {
	expect(servable('/assets/materials/grown.bin')).toBe(true);
	expect(servable('/assets/ground.bin')).toBe(true);
	expect(servable('/versions/data/ground-3309fe29.bin')).toBe(true);
	expect(servable('/assets/../../.env.bin')).toBe(false);
	expect(servable('/film/stage.ts')).toBe(false);
});
