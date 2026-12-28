// Many coarse frames make one sharp picture. A phone's screen has four and more pixels for each one
// its card can draw in time; but the city stands still while one looks at it, and each frame looks
// a part of a pixel beside the last one (nudge.ts). So the screen's own picture is kept, carried
// along with the camera (back.ts), and every frame adds what it has seen (gather.glsl.ts).
//
// It takes the place of the drawn picture's second sample and of the step that smooths its edges:
// both are what the gathering does by itself.
import {
	LinearFilter,
	Matrix3,
	type PerspectiveCamera,
	type Texture,
	UnsignedByteType,
	Vector2,
	Vector3,
	type WebGLRenderer
} from 'three';
import type { Frame } from '../../part';
import type { Mark } from '../develop';
import { paint, picture, step } from '../quad';
import { Back } from './back';
import { plain, refines } from './finer';
import { GATHER_GLSL, MARK_GLSL, SHOW_GLSL } from './gather.glsl';
import { list, listing, unlist, WAYS } from './movers';
import { nudge, ROUND, spotOf, straighten } from './nudge';

/** How it weighs, tried on frames of the city against a picture with many samples in each pixel. */
export const WEIGHS = {
	/** How fast a drawn pixel's worth falls with its distance: to a half within so much of a pixel of
	 * the screen, and for a frame alone, of a drawn one. */
	TIGHT: 2.4,
	SOFT: 2.6,
	/** Most that the past is worth, in frames that hit the middle; and while the camera moves. */
	MOST: 12,
	MOVES: 3,
	/** On water: only so many that the glitter does not flicker. */
	FLOWING: 1,
	/** And when the light is suddenly another: somebody is turning the clock. */
	JUMPS: 1,
	/** How far it may be from what this frame shows around, in spreads of that; and from which
	 * difference on it counts as something else. Both are wider where all around is worth more than
	 * KNOWN: there nobody has walked by. */
	BOX: 2.2,
	NOTICED: 0.04,
	KNOWN: 9,
	BOX_KNOWN: 3,
	NOTICED_KNOWN: 0.12,
	/** How alike both sides of a wire are to what is seen in its place, against the wire itself. */
	WIRE: 0.35,
	/** How much of the past stays where something else stands now, and where a wire was missed: while
	 * the camera moves, and between places that are known. */
	LEFT: 0.05,
	WEARS: 0.4,
	STANDS: 1,
	/** What a frame alone is worth to the next one, if nobody knows where it has gone. */
	PASSES: 0.2,
	/** Where little is known around, not much more can be known here. */
	SPREADS: 1.1,
	PLUS: 0.15,
	/** From this worth on only what looked close by counts; before that the frame alone, and so much.
	 * While the camera moves nothing gets as far, and sooner is sharper. */
	SURE: 5,
	SOON: 3,
	ALONE: 1,
	/** Whoever moves by so many pixels of the screen in a frame begins to be worth less to the next one,
	 * and at twice as many only so much: it halves the stairs of a slanting edge. And none at all where
	 * more than such a share of what is around has changed. */
	RUNS: 24,
	QUICK: 1,
	ASTRAY: 0.3,
	/** Below this worth the frame alone is looked at more closely (../enlarge.ts) while the camera moves:
	 * more would be every pixel then, for little. Where only somebody else moves it is up to SURE. */
	FRESH: 1.5
};

/** Hours that no clock of the city goes in one frame, and lightning that everybody notices. */
const SUDDEN = 0.05;
const FLASH = 0.1;
/** How much of the sharpness that carrying the picture along costs is given back: more is lost while
 * the camera moves, for it falls between other pixels in every frame then. */
const SHARP = { still: 0.16, moving: 0.2 };

export class Gather {
	private readonly kept = [this.shelf(), this.shelf()] as [
		ReturnType<typeof picture>,
		ReturnType<typeof picture>
	];
	private readonly back = new Back();
	/** The ways back, for the camera's own first. */
	private readonly turns = [
		this.back.turn,
		...Array.from({ length: WAYS - 1 }, () => new Matrix3())
	];
	private readonly steps = [
		this.back.step,
		...Array.from({ length: WAYS - 1 }, () => new Vector3())
	];
	private readonly drawn = new Vector2(4, 4);
	private round = 0;
	private anew = true;
	private readonly light = { hour: 0, season: '', flash: 0 };
	private readonly gathering = step(
		GATHER_GLSL,
		{
			tFlat: { value: null },
			tDepth: { value: null },
			tWas: { value: null },
			uDrawn: { value: this.drawn },
			uOut: { value: new Vector2(4, 4) },
			uNudge: { value: new Vector2() },
			uDeep: { value: this.back.deep },
			uTurn: { value: this.turns },
			uStep: { value: this.steps },
			uStill: { value: false },
			uTrust: { value: 0 },
			uTurnOf: { value: 0 }
		},
		Object.fromEntries(Object.entries(WEIGHS).map(([name, n]) => [name, n.toFixed(3)]))
	);
	private readonly showing = step(SHOW_GLSL, {
		tNow: { value: null },
		uSharp: { value: SHARP.still }
	});
	/** For the film (develop.ts): it says which pixel is the nearest. */
	readonly mark: Mark = {
		head: MARK_GLSL,
		alpha: 'nearest(tLit)',
		uniforms: { tDepth: this.gathering.uniforms.tDepth! }
	};

	private readonly whole: WebGLRenderer['getDrawingBufferSize'];

	constructor(private readonly renderer: WebGLRenderer) {
		// Whoever asks how many pixels there are (drops of water, a mirror, rain) means those they will
		// be drawn with, not those of the screen.
		listing.on = true;
		this.whole = renderer.getDrawingBufferSize;
		renderer.getDrawingBufferSize = (to) => to.copy(this.drawn);
	}

	/** Four bytes a pixel: what is kept has been on the film already. */
	private shelf() {
		return picture({ type: UnsignedByteType, magFilter: LinearFilter });
	}

	/** The page's own pixels, how many of the screen's there are to each, and how many are drawn. Only
	 * the screen's take room here: with fewer drawn ones the past stays what it is. */
	size(width: number, height: number, screen: number, drawn: [w: number, h: number]): void {
		const { renderer } = this;
		const out = this.gathering.uniforms.uOut!.value as Vector2;
		const [wide, high] = [Math.floor(width * screen), Math.floor(height * screen)];
		this.drawn.set(...drawn);
		const { domElement: canvas } = renderer;
		if (canvas.width !== wide || canvas.height !== high) {
			renderer.setPixelRatio(screen);
			renderer.setSize(width, height, false);
		}
		if (out.x === wide && out.y === high) return;
		out.set(wide, high);
		for (const target of this.kept) target.setSize(wide, high);
		this.anew = true;
	}

	/** Moves the picture that is about to be drawn, and tells the surfaces how fine it will be. */
	begin(camera: PerspectiveCamera): void {
		const { back, turns, steps } = this;
		back.look(camera);
		list((place, then, now) => back.of(then, now, turns[place]!, steps[place]!));
		this.round = (this.round + 1) % (ROUND * 64);
		const spot = spotOf(this.round);
		(this.gathering.uniforms.uNudge!.value as Vector2).set(...spot);
		nudge(camera, spot, this.drawn.x, this.drawn.y);
		refines((this.gathering.uniforms.uOut!.value as Vector2).x / this.drawn.x, this.round);
	}

	/** The city is drawn: whoever asks the camera now gets its true picture. */
	end(camera: PerspectiveCamera): void {
		straighten(camera);
		plain();
	}

	/** Lays the frame to those before it, and shows them all. */
	show(frame: Frame, flat: Texture, depth: Texture): void {
		const { renderer, kept, gathering, back } = this;
		const u = gathering.uniforms;
		u.tFlat!.value = flat;
		u.tDepth!.value = depth;
		u.tWas!.value = kept[0].texture;
		u.uStill!.value = back.still;
		u.uTrust!.value = this.trust(frame);
		u.uTurnOf!.value = this.round % 64;
		paint(renderer, gathering, kept[1]);
		kept.reverse();
		// While one version of the city is wiped over another there are two pictures in each frame,
		// and neither is the past of the other.
		this.anew = renderer.getScissorTest();
		this.showing.uniforms.tNow!.value = kept[0].texture;
		this.showing.uniforms.uSharp!.value = back.still ? SHARP.still : SHARP.moving;
		paint(renderer, this.showing, null);
	}

	/** What the past is worth to this frame. A time that stands still is a cut, unless the camera does
	 * as well: then somebody has stopped a film and looks at it. */
	private trust({ dt, air }: Frame): number {
		const { back, light } = this;
		const { hour, season, flash } = air;
		const jumps =
			season !== light.season ||
			Math.abs(hour - light.hour) > SUDDEN ||
			Math.abs(flash - light.flash) > FLASH;
		Object.assign(light, { hour, season, flash });
		if (this.anew || this.renderer.getScissorTest() || back.lost || (!dt && !back.still)) return 0;
		if (jumps) return WEIGHS.JUMPS;
		return back.still ? WEIGHS.MOST : WEIGHS.MOVES;
	}

	dispose(): void {
		unlist();
		this.renderer.getDrawingBufferSize = this.whole;
		for (const target of this.kept) target.dispose();
		this.gathering.dispose();
		this.showing.dispose();
	}
}
