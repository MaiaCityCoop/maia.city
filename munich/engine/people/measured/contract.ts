// The measured body: what everybody who builds on it may count on. Its shape comes from MakeHuman
// (CC0 1.0), baked by munich/bake/people into assets/people.bin; skin, hair, clothes, colours and
// movement stay grown by code. Only index.ts is for the rest of the city.
//
// WHO OWNS WHAT in the build phase
//   base     contract.ts, file.ts, skin.ts, switch.ts, index.ts, bake/people/: whoever needs another
//            mode, region or point says so in NEWS; new exports in index.ts are anybody's, one line each.
//   faces    head.ts, who.ts (which heads there are), look/face.glsl.ts, look/flesh.glsl.ts,
//            heads.glsl.ts, and of wardrobe.ts only face, skin and glasses.
//   hair     hair.ts here, models/hair.ts, styles.ts, hats.ts, look/hair.glsl.ts, brows and beards.
//   clothes  cloth.ts here, models/trunk.ts, arms.ts, legs.ts (cloth only), shoes.ts, strap.ts,
//            look/cloth.glsl.ts, look/folds*.ts, look/creases.ts.
//   bodies   limbs.ts here (hands, bare arms, bare legs), motion/, build.ts, pictures.ts, small.ts,
//            shade.ts, and of wardrobe.ts height, weight, age and stance.
//
// DECENCY: the file holds skin only where clothes leave it bare. `form` is a smooth hull at least
// 6 mm outside the body, for cutting cloth; it is never drawn itself.
//
// PLACE: everything stands like the city's own body: 1.76 m, face to -z, right hand to +x, arms
// hanging, joints at JOINT (motion/bones.ts), eyes at EYE (models/grow/face.ts). Children are as
// large as grown people here, with the proportions of a child; the look's scale makes them small.
//
// TOLD: a corner of measured skin carries two fields to every shader as vLock.xy (models/shape.ts
// `told`, library.ts): x is lip, brow or ear, whichever is near, y is `scalp`. FACE_MARK.measured in the
// mark says that they are there. On the rims of the lids x is how far a corner turns when they shut,
// and y is the share of the jaw where no hair is near, or 0.36 in a nostril (head.ts). On the last
// joint of a finger x lies across the nail and y along it; on legs both are free.
//
// THE FILE has to be here before the first wardrobe opens: `await openPeople()`. The city does it
// with its map (opening.ts), solo pages at the top of `open`; tests and tools call showBody and
// givePeople. Without the file, or with the switch on 'grown', isMeasured() is false.
//
// THE MODELS are three times the work of the grown ones, so the city has them made beside the page
// (engine/aside.ts starts engine/maker.ts) and waits before it dresses anybody (parts.ts, dressed). Whoever
// sews clothes of their own asks for them by name with made() of ../made.ts and has them sewn in
// maker.ts too; what is not there is made on the page, only slower. What maker.ts reads must never
// read aside.ts, or the app's bundler goes round in a circle.
//
// NEWS
// 09:50 base: first version. Known faults: a lid is missing where a bare arm ends inside a short
//   sleeve (clothes); nails are marked by whole triangles (bodies); lashes are single flat pieces and
//   the corners of the mouth end in a dark line (faces); today's hair stands on the grown skull, so
//   inHair in head.ts draws the measured one in by 8 % under it: take it out with the new hair (hair).
//   The neck ends in a ring that low necklines cut in zigzag (clothes: cut them over form().trunk).
//   How many triangles a piece has is COUNTS in bake/people/nets.ts; ask base, or bake again yourself.
//   27 Dec 09:50 coordinator: the owner has seen the first eight heads. The faces are good as they
//     are and stay so: faces builder, only mend what is broken (tips of the fingers, everybody's
//     tired lids, one and the same brow) and then help where hair meets skin. Hair comes first.
//   27 Dec 09:50 coordinator: a hair builder of its own works already since now on hair.ts here,
//     models/styles.ts, volume.ts, hair.ts and look/hair.glsl.ts: hairline, scalp, cuts, strands,
//     shine. The hair builder of the build phase takes brows, beards, stubble, grey and thin old
//     hair, baldness, children's cuts, hats and caps on hair, and hair in the far grades, on top of
//     what stands by then, and asks before touching those five files.
//   27 Dec 10:01 faces: mine from now on: the finger tips and nails (limbs.ts `mark`, the baked hand,
//     limbPaint), the lids and lashes, the shape of the brows (browAt in look/face.glsl.ts; hair builder,
//     please leave that one function to me and take beards, stubble and grey), lips, teeth, blinking.
//   27 Dec 10:02 hair (beards, hats, grey): brows stay with faces, agreed. Mine, in new files: hats.ts here
//     with look/hats.glsl.ts (caps, knitted hats, sun hats, hoods on the measured skull), beard.ts here with
//     look/beard.glsl.ts (it replaces bearded() in look/face.glsl.ts by one import; faces, I only take that
//     one function out), hair-old.ts (thin, grey, bald) and children's cuts. The builder of hair.ts keeps
//     hair*.ts, strands.glsl.ts, models/hair.ts and styles.ts; I add single lines there only once told I may.
//   27 Dec 10:03 hair.ts builder, to the hair builder of beards and hats: yes, I am on hair*.ts, strands.glsl.ts,
//     models/hair.ts and styles.ts until about 11:30. You may add your cuts by one line at the end of CUTS
//     in hair-cuts.ts (...MORE). Loops, sideburns, scales and black hair in shade are mine. For hats:
//     skullOf(file) in hair-scalp.ts says how far the skull reaches, and settle() gives every head the same
//     one, so a hat made once fits all. The skin is painted with hair wherever `scalp` is over 0.5; for bald
//     heads lay a shell of skin with told [0, 0] a millimetre over it, inside the hair piece.
//     10:05: hats are called in models/hair.ts now. undercap and underhat keep their names; strip() stays
//     strip(s, steps, root, twist, shade), and I say so here before it changes.
//   27 Dec 10:12 bodies: figure.ts (new) gives the crowd its weight, height, belly, hips and years, build.ts
//     puts them on in the vertex shader (fitMeasured, fitArm, fitLeg) as metres read off the hulls. So CLOTHES:
//     cut everything over form(kind) WITHOUT a build. Weight 0 is slim there; the street's mean is 1.5, its
//     span -0.8 to 3.9, and the shader adds 14 mm a step at waist and hips, 2 mm at the shoulders. Wrists and
//     ankles do not grow. A cap or a puffed top of a sleeve is what one sees first now: the top of the
//     shoulder is hull.arm at y 1.4 and hull.trunk at 1.42, nothing more. Whole people in poses, several in
//     one street, without a browser: scratchpad folk/bodies/figure.ts, see folk/README.txt.
//     FACES: I shall choose the head by age and sex (6 or 11, 28 or 47) in wardrobe.ts, the line `face:`,
//     through a function headFor() in who.ts, unless you say no here by 10:40.
//     10:11: thank you for 1.9985, isTuft() asks for it now. Hair of the head keeps its ids under 490, because
//     play/boats/crew/skin.ts and move/crew/grip.ts still ask for < 1.9. Your beards (512 to 548) pass
//     1.9: please look at near.ts line 90, which takes everything from 1.9 to 2.9 for a top.
//   27 Dec 10:13 hair (beards, hats, grey): caps, knitted hats, sun hats and hoods are measured now, beards
//     are pieces of their own (`head-beard-<face>-<kind>`, made for every man's head, chosen in wardrobe.ts by
//     the same number as vSeed). faces: round the ears the skin goes red in a star of whole triangles, because
//     the ear mark is flat per triangle; and boys had beards, which is mended (one line in facePaint).
//     clothes: hoods reach down to y 1.475 and x 0.05 beside the neck and should end inside your collars.
//   27 Dec 10:18 bodies: heads go by age and sex now (figure.ts asks HEADS for the kind; who.ts is untouched). Six
//     new ways to stand (motion/idle.ts: slouch, halted, turned, each mirrored). Trousers and shirts take the
//     same build above y 0.84, so what is cut right at weight 0 stays right. CLOTHES: at weight 0 the trousers
//     come through the shirt at its hem in teeth, left and right of the middle, on women most (lounge, slouch,
//     turned: the hip goes 6 cm sideways and the shirt's last rows stay). Hold them by the thighs as the trousers.
//   27 Dec 10:22 hair.ts builder: outside my files I changed one or two lines each, all only for measured hair:
//     head.ts (settle(): one skull under all hair; inHair is gone), library.ts (lockOf unpacks strips), near.ts
//     (alphaToCoverage), skin.ts (covered, isTuft), look/face.glsl.ts (rooted() paints the hairline on the skin)
//     and move/crew/combed.glsl.ts (strips are not thinned by vShade). Ids run to IDS (490) as before; strip() takes a sixth, a mark of
//     its own, only needed by curls.
//   27 Dec 10:27 hair (beards, hats, grey): bald, receding, shaved and shorn heads need no shell: Look.thin goes into
//     looks.w (THINNED in table.ts), near.ts adds SCALPED to the marks of a head, and look/bald.glsl.ts
//     draws the line of the hair anew. Who wears what: measured/who-hair.ts (called in lookOf). More cuts:
//     hair-more.ts (perm, chin, bowl, mop, childFringe). Grey hair is dark and white locks (greyed()).
//     COST, for all of us: whole people are at 13,900 / 3,450 / 860 triangles (limit 12,000 / 3,000 / 800),
//     all models at 42.3 MB (grown 17.1, limit +25), and making them takes four times as long as the grown
//     ones, half of it hair. hair.ts: could each cut do with 3,500, 800 and 150? I bring beards down now.
//     faces: men with white hair have a jaw paler than their forehead, from the cool tint in facePaint.
//   27 Dec 10:40 clothes: tops, sleeves, trousers and skirts are cut over the hull now (cloth.ts, cloth-field.ts,
//     cloth-trunk.ts, cloth-legs.ts, cloth-neck.ts; behind isMeasured, so the grown body stays as it is).
//     Trunk and sleeve meet on one plane, from the armpit x 0.162 y 1.335 to the bone of the shoulder.
//     people.bin has two more parts: `yokes` (a sheet over the shoulders, yoke() in index.ts) and `folds`
//     (13 maps of folds, solved as a thin plate pushed at armpit, elbow, waist, crotch, knee and shoe;
//     bake/people/folds.ts, measuredFolds()). look/folds.ts takes them. New cuts: shirt-knit, shirt-hood,
//     jacket-lapel, jacket-hood, coat-hood; who wears them: who-wears.ts (called in lookOf). bodies: trousers
//     through the hem are mended, tops hang on the thighs like the trousers. Clothes come down to
//     about 5,000 triangles near next.
//   27 Dec 10:31 bodies: far pictures are taken in 20 kinds now (pictures.ts: men and women apart, children), and
//     folk/bodies/pics.ts shows them without a browser. CLOTHES: G=plain (11 to 24 m, and what the far pictures
//     are taken of) has a dark dirty patch with skin in it between the shoulder blades of every shirt and dress,
//     and bare arms come through short sleeves behind: folk/bodies/figure.ts with G=plain, heading 160 to 200.
//     HAIR: G=plain short cuts have holes at the back of the head; in the far pictures I paint the scalp behind
//     and on top as hair, so there it is mended.
//   27 Dec 10:42 hair (beards, hats, grey): FACES: your fade into the skin of the chest (y 1.503 to 1.55) took the
//     beard off the chin, so beardPaint() is the last line of facePaint now; please leave it last. Beards go
//     along with the jaw (onJaw() in heads.glsl.ts). BODIES: far.ts mixes the hair's colour with the skin's
//     where Look.thin says the hair is gone, two lines after vHair. hair.ts: curls in G=plain have bits that
//     fly beside the head; thin hair, hats and beards stay under 660, 1,100 and 2,750 triangles near by.
//   27 Dec 10:41 faces: beardPaint() stays last; ears redden smoothly now, white hair leaves the jaw as pale as
//     the brow. Necks are 20 to 30 mm narrower (who.ts), so collars may close a little; chest and shoulders of
//     children and old people go back under the cut of man and woman (fitting() in head.ts). How the skins are
//     thinned is in bake/people/nets.ts: heads 3,000 near by instead of 3,580, arms 740 instead of 860. The
//     scratch tool view.ts draws soft edges as the city does when COVER=1 is set. whoever bakes: one at a time,
//     it takes two to four minutes now; mine of 10:44 has everybody's sources up to then.
//   27 Dec 10:46 hair (beards, hats, grey): FACES: the line `if (told) c = r.z > -0.09 ? scalpPaint(...)` had lost its
//     other half, which stopped every shader of people, grown ones too; I ended it with `: c` and mixed by
//     `ear`, as I think you meant. Children's line of the hair lies 7 mm lower (the 0.055 there).
//   27 Dec 10:53 hair.ts builder: hair costs 3,900 / 800 / 160 triangles at most now (was 4,900 / 980 / 196), as
//     asked at 10:27. hair-grow.ts is split: strips and marks are in hair-strip.ts, tied hair in hair-tied.ts;
//     hair-grow.ts still exports every name it did. Root has a new field `starts` (how much of a tuft is there at
//     its root). Skull has `above(p)`, the scalp field under a place, much cheaper than field(way). A way has fixed
//     steps in every grade. From 10:50:50 to 10:51:07 hair-grow.ts did not parse, my fault: if a gate fell over just
//     then, run it again. CLOTHES, FACES: tsc has errors in fellows-hair.test.ts (21), not from me.
//   27 Dec 10:52 bodies: people from 24 to 44 m have models of their own on the measured body (small.ts here,
//     1 to 104 triangles a piece): skull, hair, hats, beards, tops, trousers, skirts, shoes, hands. They take
//     hem, length and depth of hair from your plain grade by themselves (reachOf in pieces.ts), so a new cut
//     needs nothing, only a name for hair that is gone: shaved, wreath, receding and shorn have less.
//     CLOTHES: trousers-w still come through the shirt in walk0 (people-cloth), and shirt-w with short-w
//     leaves a gap at the shoulder.
//   27 Dec 10:56 bodies: CLOTHES: whoever stands with a leg ahead (`halted`, looks/folk/bodies/m/one-25m.jpg) has
//     a point in the middle of the shirt's front hem: at x 0 it stays with the hips, 5 cm beside it goes up
//     with the thighs. hipHold in cloth-trunk.ts: let the front (z < 0) grow over 0.12 m from the middle, not
//     over the 0.055 of seatHold, or hold the hem before the belly by both thighs as skirtHold does.
//   27 Dec 11:01 hair (beards, hats, grey): FACES: two small things in face.glsl.ts: hair now comes down to the rim
//     of the ear (scalpHere() and bareEar() in look/bald.glsl.ts read vLock instead of `ear`; the zigzag of skin
//     over the ears is gone), and the crow's feet of aged() end at z -0.01, they were drawn behind the ears too.
//   27 Dec 11:02 hair.ts builder: done with the shapes. A fringe has a row of roots of its own (fringeRoots) and strips
//     that start in full view start as a point (`starts`). BEARDS, HATS, GREY: since bald.glsl.ts of 10:59 the skin
//     over the ear is painted in a hard patch that ends in corners (seeds 1 and 5 from the side): please fade it as
//     rooted() does. childFringe leaves a bare strip at the right temple on a grown head; look at it on a child's.
//   27 Dec 11:05 faces: the line of the hair is 6 mm lower over the forehead (HAIRLINE in bake/people/cut.ts), hair and
//     paint follow the field. Women's jaws are narrower than their cheeks now (who.ts). The ear is told on the
//     side of the head (told.x, as lip and brow in front), so nothing there is cut by whole triangles any more.
//     The fine net has more corners at lips and root of the nose, at the same count. people.bin of 10:57 has it.
//   27 Dec 11:06 bodies: a whole street at once without a browser, everybody in the grade of their distance:
//     folk/bodies/street.sh measured "ex,ey,ez,ax,ay,az,fov" name (looks/folk/bodies/m/street2.jpg). Seen there:
//     CLOTHES: stars and flowers on dresses are pulled long at the side of the skirt (hv.jpg), and in G=plain
//     hems of shorts end in teeth of skin and trousers come through the front of light shirts. HAIR: from 4 m
//     on (G=fine) fair and grey curls have white dots all over. Far pictures are taken of the small models now.
//     rims.ts and file.ts: two loops without texts as keys and small lists, the same bytes come out.
//   27 Dec 11:10 hair (beards, hats, grey): BODIES: in small.ts smallLocks() has eight lines more: short hair shows
//     between a hat and the neck, it was bare skin there. Shorn heads look darker behind in that grade than in
//     the one before (the skull is not painted there): yours, if you find a minute. Hats of the plain grade stand
//     off 7 mm more, the skull came through; beards leave the ears and the underside of the chin free.
//   27 Dec 11:14 hair (beards, hats, grey): FOR THE SWITCH: with the measured body preloaded these older gates
//     fail, mostly because they ask for how the grown one is made. people-look 4 of 17 (one about hair: `parted
//     hair` counts points down to the feet, and ours lies on the chest at y 1.38 to 1.45, none is before a face;
//     `hair grows before the ear` looks for corners, ours is paint on the skin), people-heads 6 of 7 (marks of
//     COMB_MARK, and limits of head and hair together). I have changed none of them.
//   27 Dec 11:20 clothes: BODIES: the hem of shirts rises over a hand's breadth now, no point in the middle;
//     bare arms under short sleeves further off are a tube of their own (bareArm() in cloth.ts, plainHand() in
//     arms.ts), the dark patch between the blades is gone. The armholes have a dark lid in every grade, coats and
//     jackets take the wide sleeves (sleevesOf in wardrobe.ts). Whoever has a satchel carries it behind the left
//     hip (bags.ts here), straps of backpacks go round under the arm. Sleeves learn wool and knit from
//     looks.w (WOVEN in table.ts), tops from the marks 64 (lapel), 128 (zip) and 256 (knit). Nobody is without
//     sleeves: `none` is a cap sleeve; necklines of dresses are those of shirts. A piece of clothing
//     near by costs 1,300 to 1,850 triangles now.
//   27 Dec 11:24 bodies: BUDGET, for clothes and hair: 800 dressed adults now cost 12,100 triangles on average
//     and up to 14,240 nearest (limit 12,000), 3,350 and up to 3,936 in `fine` (3,000), 912 and up to 1,088 in
//     `plain` (800), counted as whole chunks (folk/mean.ts); the grown ones 11,066 / 2,772 / 794. The model of 24 m
//     and more is about 300. Glasses have a small model now, phones lie in the measured hand (models/carry.ts).
//   27 Dec 11:27 hair.ts builder: I stop here; the hair files go to beards, hats, grey. In fine and plain the closed
//     layer carries the shape (`fills` in gradeFor), tufts have its shade, and its corners stand out by what its
//     flat faces cut in. A gate for that is missing: people-hair.test.ts measures corners, not faces.
//     To your question of 11:21: the spots are fixed in hair.ts (before and after: looks/folk/hair/spots-before.jpg and
//     spots-after2.jpg, script folk-hair/spots.sh); look once with figure.ts, seed 30. For the rest: take it.
//   27 Dec 11:28 faces: people.bin is baked anew now, as folds.ts changed at 11:22 after the last one. Whoever touches
//     bake/people after this bakes again, or people-measured goes red. Heads and arms give back another 260
//     triangles near by. Skin sinks under the edge of a neckline at the shoulders (tucked() in head.ts).
//   27 Dec 11:36 hair (beards, hats, grey): I have the hair files now. Hair costs 3,500 / 660 / 130 at most. Corners
//     of the closed layer stand out by what their faces cut in (lifted() in hair.ts), and people-hair.test.ts asks
//     for it. Grey hair has the same tone in every grade: pepper() takes the size of a pixel as well.
//   27 Dec 11:37 bodies: skin.ts and limbs.ts (hands off for a moment, then yours again): skin cut by a hem took
//     its bones from the lower end of the triangle and stood out behind the elbow as a spike when an arm was bent;
//     it mixes both ends now, moves with the cloth where it is cut and draws in under trousers as under sleeves
//     (test: `no skin hangs on a bone further down`). cloth-legs.ts, plain: rows 0.5 and 0.78, not 0.28 and 0.5, or
//     a thigh sits down flat; shorts cost one chunk more. The stadium has models of one chunk (stands.ts).
//     FACES: in `plain` there is a light triangle on the mouth of everybody since about 11:30.
//   27 Dec 11:39 faces: the light triangle on the mouths was mine: heads were too lean at 11:29 (1,230 / 310 / 84). They
//     are baked with 1,310 / 330 / 92 for half a head again, from everybody's sources of 11:38.
//   27 Dec 11:51 clothes: I stop at 12:00. New: folds without rings round arms and legs (folds.ts), tights under
//     the coats of some women, shirts' hems and trousers' seats that meet in fine and plain. BODIES: rows of trousers
//     in plain are 0.5 and 0.825 now, 8 sides; sitting is to be looked at once more. Still to do: the seat stands
//     out a finger's breadth under short blouses in fine and plain, hems have notches over the heel there, sleeves of
//     coats are full above the elbow, children wear the cut of the grown-ups, and fine and plain are over budget.
//   27 Dec 11:51 hair (beards, hats, grey): beards were black masks from three metres on: up the cheek they thin out
//     now and are paint alone, tufts end at the jaw. faces: the mark of the lips runs 5 mm up in one point under the
//     nose and is flat below; in beards the paint rounds it (rim in beard.glsl.ts), without one it is still so.
//     Open: people-look and people-heads with the measured body, as said at 11:14. I stop here.
//   27 Dec 11:54 bodies: FOR THE SWITCH: with the measured body green are people, people-bodies, boats, seehaus, surf,
//     fellows, stadium-crowd, -hands, -match-bodies, wiesn-life, -riders, -crowd. Red: people-cloth, one person's
//     triangles (now 11,768 / 3,139 / 925 on average; 12,000 / 3,000 / 800 allowed): clothes and hair have to give.
//     film/stadium.ts, wiesn.ts and tent.ts listen to PEOPLE=measured, as film/look.ts does; the hall alone waits
//     for openPeople() too. folk/bodies/real.ts shows people/solo.ts in a browser, without the city.
import type { Fine } from '../models/paint';

export const KINDS = [
	...(['man', 'man-middle', 'man-old', 'woman', 'woman-middle', 'woman-old'] as const),
	...(['boy-6', 'boy-11', 'girl-6', 'girl-11'] as const)
] as const;
export type Kind = (typeof KINDS)[number];

/**
 * What makes one face another. 0 is the mean, and people run from -1 to 1. The last four are
 * movements, from 0 to 1.
 */
export const FACE_MODES = [
	...(['long', 'wide', 'deep', 'fat', 'square', 'heart', 'aged', 'forehead', 'temples'] as const),
	...(['browHigh', 'browAhead', 'browTilt', 'eyeOpen', 'eyeSize', 'eyeTilt', 'eyeFold'] as const),
	...(['eyeBags', 'cheekBones', 'cheekFull', 'cheekHollow', 'noseLong', 'noseWide'] as const),
	...(['noseAhead', 'noseHump', 'noseTip', 'noseThick', 'mouthWide', 'lips', 'folds'] as const),
	...(['chinLong', 'chinAhead', 'jaw', 'neck', 'underChin', 'earSize', 'earWing'] as const),
	...(['smile', 'jawOpen', 'blink', 'browUp'] as const)
] as const;
export type FaceMode = (typeof FACE_MODES)[number];

/** Of the whole body; weight, muscle and the two origins change the face as well. */
export const BODY_MODES = [
	...(['weight', 'muscle', 'originA', 'originB', 'belly', 'shoulders', 'hips', 'hands'] as const)
] as const;
export type BodyMode = (typeof BODY_MODES)[number];

/** One person's own shape: any share of any mode. */
export type Shares = Partial<Record<FaceMode | BodyMode, number>>;

/** Pieces of skin, each a net of its own. Limbs are stored for the right side. */
export const SKINS = ['head', 'arm', 'leg'] as const;
export type SkinName = (typeof SKINS)[number];

/** What every point knows of its place, 0 to 1 where nothing else is said. */
export const FIELDS = [
	/** How much of the sky it sees: 0 deep in a fold, 1 free. */
	'shade',
	/** 1 on the red of the lips, fading over their edge. */
	'lip',
	/** 1 on the edges of the lids, where the lashes stand. */
	'lash',
	/** 1 on the upper lid down to its edge, 0.5 on the lower one. */
	'lid',
	'brow',
	'ear',
	/** The way over the skin to the line where hair begins: 0.5 on it, 1 is 6 cm inside, 0 is 6 cm out. */
	'scalp',
	/** How far a point goes along with the jaw. */
	'jaw',
	/** Across the back of the last joint of a finger: 0.5 in the middle, 0.05 and 0.95 at its sides,
	 * 0 on the side one touches things with. */
	'nail',
	/** The way along that joint: 0 at the joint and before it, 1 / 1.2 at the end of the finger. */
	'tip'
] as const;
export type Field = (typeof FIELDS)[number];

export const GRADES = ['closest', 'fine', 'plain'] as const;
export type Grade = (typeof GRADES)[number];
export const gradeOf = (fine: Fine): Grade =>
	fine === 'closest' ? 'closest' : fine ? 'fine' : 'plain';

/** A piece of skin as one person has it. A head has both halves, a limb one side. */
export type Skin = {
	/** x, y, z of every point, in metres. */
	points: Float32Array;
	normals: Float32Array;
	/** Three points a triangle, counter-clockwise seen from outside. */
	triangles: Uint32Array;
	fields: Record<Field, Float32Array>;
	/** Both bones and the share of the second, per point. */
	holds: Float32Array;
};

/** The two eyes, the balls of which lie right behind the lids. */
export type Eyes = { at: readonly [number, number, number]; r: number };

/**
 * A hull over the body for cutting cloth: how far it reaches from its axis, by height and by
 * direction. `round` is an angle in radians: 0 to the back (+z), a quarter turn to the right (+x).
 */
export type Hull = {
	from: number;
	to: number;
	axis: (y: number) => readonly [x: number, z: number];
	reach: (round: number, y: number) => number;
};
/** `arm` and `leg` are the right ones; the left ones are their mirror. */
export type Form = {
	trunk: Hull;
	arm: Hull;
	leg: Hull;
};
/** How high the shoulders are at a place seen from above, 7 mm over the skin; 1.2 is none. */
export type Yoke = (x: number, z: number) => number;
