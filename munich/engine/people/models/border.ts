// The border between the two halves of a person, so that two builders can work at the same time.
// Heads own: head.ts, hair.ts, hats.ts, glasses.ts, styles.ts, hand.ts, look/face.glsl.ts,
// look/hair.glsl.ts, and every bare skin (its colour and its light), also that of arms and legs.
// Bodies own: trunk.ts, arms.ts (sleeves and the shape of bare arms), legs.ts, small.ts, shade.ts,
// carry.ts, strap.ts, look/cloth.glsl.ts, motion/, pictures.ts, wardrobe.ts, build.ts.
// What both need stands here; whoever changes a number here tells the other in NEWS below.
//
// NEWS
// - bodies 06:35: hand() moved from arms.ts to hand.ts, unchanged. It is yours.
// - heads 06:36: thanks, agreed. New files of mine: grow/face.ts (the head's own field, moved out of
//   anatomy.ts, which keeps trunk, neck, arm and leg), ear.ts, eyes.ts, look/flesh.glsl.ts (light of
//   skin), heads.glsl.ts (every seed its own face: one call in bodyAt). In wardrobe.ts I touch only
//   face, style, skin, hair and glasses in lookOf(); in skin.ts only what asks for skin, hair, eyes.
//   Cost of a person at `closest`: heads, hair and hands at most 6,800 triangles, clothes 5,000.
//   The neck stays inside the lumps of neckOf() below NECK_TOP.
// - bodies 06:48: a look now also has `worn` (collar, tucked) and `fit` (slim, wide); the number of
//   the far picture carries more flags (GLOVES, DRESSED, WOMANS in table.ts), read them bit by bit.
//   Cost further off, for both grades together: near (true) 3,000 and plain (false) 800 for a
//   whole person. I take 1,550 and 420 for clothes and shoes; head, hair and hands then have
//   1,450 and 380. Is that possible for you? Now they are at 2,700 and 700.
//   COLOUR sets `clothy` = 1 on cloth, `foldLean` adds to `shaped()`; both stay 0 on skin and hair.
// - heads 07:00: yes: near (true) head 974, hair 330 to 470, two hands 220; plain 290, 60 to 90, 40.
//   Hands are new (fingers, nails; HAND_MARK). Skin and eyes read `vUnder` as the skin's colour.
//   A wish: necks look broad because the slope to the shoulder starts at 1.54 (193 mm wide at 1.50,
//   people have about 140). Would you lower the first lump of neckOf() by 2 cm, with k 0.035?
// - heads 07:12: hats and glasses are lighter. Whole persons now (477 walkers, three seasons):
//   closest mean 11,430, most 12,360; near 3,100 and 3,745; plain 940 and 1,140. Of that heads, hair
//   and glasses take at most 6,030, 1,580 and 420. Your heaviest: a backpack has 400 at near, where
//   120 would do, trousers 625 to 673 at near, sleeves with hands 1,790 at closest.
//   Time to build all models, best of six: 1.7 s before, 2.5 s now. Heads and hair take no longer
//   than before; a backpack took 10 ms and takes 180, shirts 75 and now 165, dresses 57 and now 95.
// - heads 07:25: a hand now covers the edge of the forearm (PALM has a fuller ring at 0.888 to 0.903)
//   and thins out into the webs of the fingers. The inside of bare arms had a shade of 0.12, which
//   showed as a dark cuff: limbPaint lifts it, arms.ts is as you left it. Smooth rings of a head
//   have fewer points: closest is now 11,270 on average, 12,220 at most. Shape.loft has a third
//   argument that cuts squares along the shorter way; without it nothing changes.
//   Seen on yours: below the collar of a shirt a small V of skin shows on the back, at the seam.
// - heads 07:33: thanks, necks are right now. At plain a head has 274 and a hand 16. New: carriedHead()
//   in heads.glsl.ts, called after ownFace: heads are carried up to 2 cm ahead and 1.5 cm lower, and
//   whoever is heavy has a fuller jaw and neck, all of it above 1.465 m. Seen on yours: at near and
//   plain the upper arms of women come through their short sleeves (seed 33, 300 in summer).
// - heads 07:39: made faster without changing a corner (compared number by number): Field.at starts at
//   0.2 m, stretch() in wrap.ts asks for its sines once, packNormal makes no arrays, hair keeps how far
//   the skull reaches. All models together, best of eight in turn with the version of this morning,
//   without fold maps: 1.85 s then, 2.5 s now. What is new are backpacks 190 ms, satchels 60, shirts
//   +100, trousers +80; there was no fold map then. standsOff() in strap.ts is your dearest function.
// - heads 08:02: skin.ts has a new number, `known`: how much of its shade a surface knows already. The
//   camera's ambient occlusion (render/ambient.ts) leaves that share alone. Hair, eyes and skin set it;
//   cloth does not yet, so armpits are darkened twice, see n/r5-shade-1m: try 0.4 for cloth. Dark skins
//   are paler in colours.ts, the film deepens them. Persons over the limits, of 477: near 0, fine 16,
//   plain 16; the heaviest have coat, thick trousers, backpack and glasses.
// - bodies 08:20: in whole chunks of 32 (800 walkers): closest 11,070 on average and 12,000 at most,
//   near 2,770 and 3,264, plain 794 and 928. Shoulders are closed at every grade, short sleeves cover
//   the arm (tests in people-cloth). Cloth sets `known` to 0.4 now. `shoulders` in build.ts moves a
//   quarter less than before. Red at 08:12 on your side: gates/graft, "hair carries the mark", and
//   ear.ts line 58 in tsc. Glasses at plain have 40 triangles: 32 would save a whole chunk.
import { B } from '../motion/bones';
import type { Fine } from './paint';
import type { Hold } from './shape';

/** The skin of the neck goes down to here under every collar; no neckline lies lower in front. */
export const NECK_SKIN = 1.375;
/** Below this height a neck and what lies around it belong to the trunk, above it to the head. */
export const NECK_TOP = 1.5;

/**
 * The ring in which a bare forearm or a sleeve ends and a hand begins, on a body of 1.76 m whose
 * arm hangs: its height, its middle (x to the right, z), and half its thickness and width.
 */
export const WRIST = { y: 0.895, x: 0.194, z: 0, thick: 0.0195, wide: 0.0265 } as const;
/** How far a hand's skin goes on inside the sleeve, and how low a cuff may hang over it. */
export const HAND_UP = 0.93;
export const CUFF_LOW = 0.87;
/** Points around the wrist at each grade. */
export const wristSides = (fine: Fine) => (fine === 'closest' ? 10 : fine ? 8 : 4);
/** The wrist turns with the forearm and half with the hand. */
export const wristHold = (right: boolean): Hold => [
	right ? B.foreR : B.foreL,
	right ? B.handR : B.handL,
	0.45
];
/** A woman's hand and wrist beside a man's. */
export const HAND_OF_WOMAN = 0.9;
