// The chest of bodies and clothes stays open for as long as somebody walks. The pictures of people
// far off are five megabytes on the card, and belong to those who show them: when the last of them
// has gone, so have the pictures, whoever else still has the chest.
import { afterAll, expect, test } from 'bun:test';
import { WebGLRenderer } from 'three';
import { closeChest, openChest } from '../engine/lake/chest';
import { keepBook } from '../film/weight/card';
import { paperCanvas, paperPage } from '../film/weight/paper';

afterAll(paperPage());

test('the pictures of people far off go with the last who shows them', () => {
	const canvas = paperCanvas(64, 64);
	const book = keepBook(canvas.getContext('webgl2')!);
	const renderer = new WebGLRenderer({ canvas });
	const held = () => Object.values(book.held()).reduce((a, b) => a + b, 0);
	// Whoever walks: the crews of the trams and boats.
	const walker = openChest();
	const before = held();
	const [garden, shore] = [openChest(), openChest()];
	const target = garden.pictures(renderer);
	expect(shore.pictures(renderer), 'the same for everybody').toBe(target);
	const shown = held();
	expect(shown - before).toBeGreaterThan(5e6);
	garden.unseen();
	closeChest();
	expect(held(), 'the shore shows them still').toBe(shown);
	shore.unseen();
	closeChest();
	// The models they were taken of lie in the table, which is everybody's.
	expect(held() - before).toBeLessThan(shown - before - 5e6);
	expect(walker.pictures(renderer), 'taken anew for whoever comes later').not.toBe(target);
	walker.unseen();
	closeChest();
});
