# Modules: games and things that anybody may write

A module is one file: a `.wasm`, or a plain JavaScript that runs in QuickJS inside WASM. It lives in
a worker of its own, gets numbers and gives back numbers. The city checks every one of them, draws,
sounds and writes. Today only files whose fingerprint stands in `munich/games/*/manifest.json` load.

**It gets** the version of the door, a seed, its own clock in fixed steps, the floor and the solid
things of its own place, and who is inside: number, feet, eyes, stick, key. **It never gets** names,
accounts, money, the page, storage, the network, the date, real chance, or where in the city it is.
Same inputs, same outputs, bit for bit. **It may not** bring shaders, pictures, fonts or glue code.

## A game in ten steps

1. `munich/games/<name>/manifest.json`: copy the one of `bell`. `place.at` is the middle in the
   city's metres, `turn` clockwise, `size` wide, high, deep; `up` metres over the ground, with
   `floor: true` for a roof, `walls: true` if nobody may leave, `way` for stairs, `bare`
   metres round the middle where no herb and no bush grows. `stands` are the solid things, `join`
   is where the key begins the game. `steps`: 10, 20, 30 or 60 a second.
2. `game.ts` takes `city` and `play` from `modules/door/script.ts`, where their types stand too, and
   calls `play({ start, step })`. Metres of the place: x right, y up, z to the front. `yaw` is
   clockwise from above, 0 looks to -z.
3. In `start`, and only there, make shapes: `city.shape(name, [{ kind, size, at, turn, round, material, colour, list }])`.
4. Put them there: `const ball = city.thing('ball', { x, y, z, yaw, pitch, roll, size, colour })`,
   then `ball.move({ x })`, `ball.gone()`. Between two steps the city glides them by itself.
5. People: `const p = city.person({ looks: 3, shirt: '#aa2222', x, z, yaw })`, `p.stand({ x, z, yaw })`,
   `p.act('strike')`, `p.leave()`. Feet follow how far you move them. `city.when.strike` is the second
   in which the paddle meets the ball. `paddle.hold(p, { hand: 'right', x, y, z, yaw, pitch, roll })`.
6. `step(players)` runs with every step. Each player has `x y z yaw pitch eye`, `ahead side` (-1 to
   1), `fast`, `key` (pressed in this step), `holds` (for as long as the key or the button is kept
   down), `plays`, `joined`, `left`; who only looks on has `plays` false.
7. `player.offer('Kick')` says what the key does; without an offer the key does nothing. A game is
   ended by `out()`, by the button on its board or by walking away, never by the key. Joining takes
   every offer back: say anew what comes next, and nothing while there is nothing to do.
   `player.bind(x, z, yaw)` keeps their feet (call it again to move them), `free()`,
   `look({ from: [x, y, z], to, lens })`, `unlook()`, `out()`. `paddle.hold(player, { x, y, z, roll })`
   moves the hand they see themselves, from where it rests.
8. `city.sound('tock', { x, y, z, loud, pitch })`, `city.score(2, 1)`, `city.say('text', seconds)`,
   `city.line(row, 'text')`, `city.floor(x, z)`, `city.solid(x, z)`, `city.time`, `.dt`, `.chance()`.
9. `bun munich/modules/keep.ts <name>` builds `game.ts` and all it imports into the one script that is
   played, `game.script`, and writes its fingerprint, after every change. Both are committed, and the
   gate builds again and compares. A long game lies in `games/<name>/parts/`. Try it alone:
   `bun munich/games/look.ts <name>` serves a page to play on; for pictures with acts see the top of
   that file. Both say in `told` which requests were dropped, and in `over` why a game ended.
   `gift` in the manifest names one small thing, `player.gift()` gives it to whoever has played to
   the end: it stands in the panel of the city from then on, on this device only. `dry: true` keeps a
   game away in rain and snow and while snow lies, so in most of the winter: nobody sweeps the
   tables. When rain begins, whoever plays reads that the others pack up, and five seconds later all
   of it is gone. The third number of `bind` turns the feet, and the gaze with them.
10. Add the manifest to `GAMES` in `modules/list.ts` and the file to `modules/files.ts`. The gate
    `munich/gates/modules.test.ts` plays every game twice in slices and compares every number.

**A game that reaches farther than its place.** `around: 27` in `place` says how many metres of the
land beside it belong to the game, `below: 24` how far down that lies (40 each at most): a ball may
fly there, whoever walks there is among the players, and `city.floor(x, z)` and `city.solid(x, z)`
answer for it in cells of a metre and a half. Such a game needs no `join`: `player.offer('Pick up the
ball')` to somebody who does not play is an invitation, their key shows it, and with it they are in.
Take it back with `offer('')` once they have gone on. `games/rooftop-football` does all of this.

**When the season turns** and nobody plays, the city closes a game and starts it again, so that its
people come back dressed for the weather. Do not count on `start` being called only once a visit.

**A game for the hands.** `player.points` is there in the step in which somebody has clicked or tapped
on the picture: `yaw` and `pitch` of the way from their eye to it; a tap presses the key as well.
`p.act('reach')` bends down, with both hands half a metre ahead at the height of a hip after
`city.when.reach`; a thing that is held from then on leaves the ground without a jump, and `move`
puts it down where the hand has brought it. `thing.solid(r, tall)` and `person.solid()` let nobody
walk through them, `solid(0)` does again; what is held is never in the way, nor is anything for
somebody whose feet are bound. `games/giant-chess` does all of this.

**A game without JavaScript.** With `"runs": "wasm"` the file is `game.wasm`. If there is a
`src/lib.rs`, `keep.ts` compiles it with rustc (target `wasm32-unknown-unknown`, 1.99 here) without
any crate or glue; other languages bring their file. A file that only tells what has changed has to
forget what it has offered whenever somebody joins or leaves. It may export more than the door asks for, for
its own gate: `games/giant-chess/src/proof.rs`.

```ts
import { city, play, type Thing } from '../../modules/door/script';

let bell: Thing;
let swing = 0;
let points = 0;

play({
	start() {
		city.shape('post', [
			{ kind: 'cylinder', size: [0.12, 2.2, 0.12], at: [0, 1.1, 0], material: 'oak' }
		]);
		city.shape('bell', [
			{
				kind: 'ball',
				size: [0.3, 0.3, 0.3],
				at: [0, -0.5, 0],
				material: 'gold',
				colour: '#e8bd66'
			},
			{ kind: 'cylinder', size: [0.01, 0.4, 0.01], at: [0, -0.2, 0], material: 'rope' }
		]);
		city.thing('post');
		bell = city.thing('bell', { y: 2.2 });
	},
	step(players) {
		for (const one of players) {
			if (one.joined) city.say('Ring it ten times');
			if (!one.plays) continue;
			one.offer('Ring the bell');
			if (!one.key) continue;
			swing = 1;
			points += 1;
			city.sound('bell', { y: 1.7 });
			city.score(points, 10);
			if (points === 10) one.out();
		}
		swing *= 0.98;
		bell.move({ roll: swing * Math.sin(city.time * 6) * 0.6 });
	}
});
```

## Words

- Pieces: `box`, `cylinder`, `ball`, `ring` (size: wide, thick, deep), `lathe` (`list`: radius, height,
  ...), `tube` (`list`: x, y, z, ...; size[0] thick), `net` (upright, `list`: mesh, cord), `board`
  (flat, every second square; `list`: across, deep, first). `round` breaks the edges of box and cylinder.
- Materials, clips and sounds: the lists at the top of `door/contract.ts`. They only ever grow at the
  end. `munich/games/kit` shows all pieces and clips: `bun munich/games/look.ts kit`.

## Limits

Script 200 kB, wasm 2 MB, heap 24 MB (wasm: 512 pages, a maximum must be declared). In a step 600
requests, 8 sounds; in all 64 shapes, 400 things, 24 people, 120,000 triangles on show and 120,000
in all shapes together. Once the game runs, 60 new things and 4 new people a step. The worker builds the shapes and lays them in one table, so that the page
only hands it on; that is why there are none after the start. A script has about
45,000 simple loops a step at 60 steps a second, 270,000 at 10; the start has 13 million. What breaks a
rule is dropped and counted; more than 200 in ten seconds, 1.5 s of silence or 40 % of every step
end the module, and all of it leaves the city. So does work for the page itself, once a game's
requests have cost it two seconds more than 40 % of its pictures (`play/patience.ts`).

## The door itself, for a .wasm

Exports `memory`, `city_abi() -> 1`, `city_in(count) -> pointer` (room for that many f64),
`city_start(count)` and `city_step(count)` -> how many f64 it answers, `city_out() -> pointer`; all
i32. A table must name a maximum, 10,000 places in all of them together, and types may only be
functions of plain numbers: no garbage-collected structs or arrays, no exceptions, for what they
hold lies outside of the memory that is counted. Imports at most `city.floor(f64, f64) -> f64` and `city.solid`. Messages in are laid out by
`START`, `STEP` and `PLAYER`, requests by `OPS` as `[what, count, ...numbers]`: all in
`door/contract.ts`, the only file both sides share. `ABI` goes up when an old number changes its meaning;
new words and requests do not change it. Kinds: `play` as above; `grow` answers once with shapes and
things, then its worker goes home and they stay; `view` may only write lines and wish for a camera.
