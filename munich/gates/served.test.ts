// What the city wears: surfaces grown by code, never the photographs they were measured against.
import { afterEach, expect, test } from 'bun:test';
import type { WebGLRenderer } from 'three';
import { loadPhotos } from '../engine/materials';
import { lighten } from '../engine/render/carry';
import { servable } from '../film/browser';

const real = globalThis.fetch;
afterEach(() => {
	globalThis.fetch = real;
	lighten(false);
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
	const last = () => asked.splice(0).map((url) => url.split('/assets/')[1]);
	expect(last()).toEqual(['materials/grown.bin']);
	// A phone fetches them at half the size.
	lighten(true);
	await loadPhotos(card);
	expect(last()).toEqual(['materials/grown-small.bin']);
});

test('the film camera finds the surfaces in their own folder', () => {
	expect(servable('/assets/materials/grown.bin')).toBe(true);
	expect(servable('/assets/materials/grown-small.bin')).toBe(true);
	expect(servable('/assets/ground.bin')).toBe(true);
	expect(servable('/versions/data/ground-3309fe29.bin')).toBe(true);
	expect(servable('/assets/../../.env.bin')).toBe(false);
	expect(servable('/film/stage.ts')).toBe(false);
});
