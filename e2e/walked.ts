import { expect, type Page } from '@playwright/test';
import { liveOp } from './accounts';

/** A world with views is a place to walk in: buttons for where to stand, no second to go to. Call it
 * from the Dashboard. */
export async function checkWalked(alice: Page) {
	const view = (id: string, title: string, x: number) => ({
		...{ id, title, eye: [x, 1.6, 4], look: [x, 1.6, 0], fov: 60 }
	});
	const ground = {
		...{ id: 'plain-ground', kind: 'program', title: 'Plain ground', data: { type: 'shade' } },
		files: {
			'surface.wgsl':
				'fn surface(p: SurfaceIn, k: Params) -> SurfaceOut { return SurfaceOut(vec3f(0.5), 0.9, 0.0, 0.0, p.normal); }'
		}
	};
	const data = {
		...{ seconds: 8, assets: {}, nodes: [], steps: [], sky: { strength: 1 } },
		sun: { height: 44, turn: 38, strength: 3, warmth: 0.3 },
		floor: { shader: { doc: 'plain-ground', at: 'main' }, params: {} },
		views: [view('gate', 'At the gate', 0), view('well', 'By the well', 2)]
	};
	for (const doc of [ground, { id: 'a-walk', kind: 'world', title: 'A walk', data }]) {
		const made = await liveOp(alice, 'engine.create', doc);
		expect(made.status, JSON.stringify(made.body)).toBe(200);
	}
	await alice.getByRole('button', { name: 'Open playground' }).click();
	// Every world is a card; without a picture it says its title.
	await alice.getByRole('button', { name: 'A walk', exact: true }).click();
	await expect(alice.getByRole('button', { name: 'Back to the Playground' })).toBeVisible();
	const places = alice.getByRole('group', { name: 'Places to stand' });
	await expect(places.getByRole('button', { name: 'At the gate' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await places.getByRole('button', { name: 'By the well' }).click();
	await expect(places.getByRole('button', { name: 'By the well' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	// The whole screen is the picture's, from side to side.
	await alice.getByRole('button', { name: 'Fill the screen' }).click();
	const leave = alice.getByRole('button', { name: 'Leave fullscreen' });
	await expect(leave).toBeVisible();
	const wide = () =>
		alice.evaluate(
			() => document.querySelector('canvas')!.getBoundingClientRect().width / innerWidth
		);
	await expect.poll(wide).toBe(1);
	await leave.click();
	// On a phone held sideways the places are one line at the top, and the picture is free.
	const size = alice.viewportSize()!;
	await alice.setViewportSize({ width: 844, height: 290 });
	await alice.getByRole('button', { name: 'Fill the screen' }).click();
	await expect(leave).toBeVisible();
	const ends = () => places.evaluate((e) => e.getBoundingClientRect().bottom);
	await expect.poll(ends).toBeLessThan(60);
	await leave.click();
	await expect.poll(() => alice.evaluate(() => !document.fullscreenElement)).toBe(true);
	await alice.setViewportSize(size);
	await expect(alice.getByRole('slider')).toHaveCount(0);
	await expect(alice.getByRole('button', { name: /^(Play|Pause) the world/ })).toHaveCount(0);
}
