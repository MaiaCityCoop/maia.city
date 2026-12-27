// Places in the city where the film camera is tried, one for each world it is meant for. Whatever a
// lens is focused on really stands there; the gate looks it up on the map.
import type { V3 } from '../../film/lens';
import { type Draft, inherit, WORLDS, type WorldName } from '../../film/worldof';
import type { Layer } from '../../film/types';

const ALL: Layer[] = ['map', 'blocks', 'trees', 'facades', 'weather', 'traffic', 'people'];

type View = { world: WorldName; shot: ReturnType<typeof inherit>; second: number; time: number };
/** `goes` is where the camera has gone by the end of the shot. */
type Own = Pick<Draft, 'take' | 'world'> & { goes?: { eye: V3; look: V3 } };

/** One held place for ten seconds, in one of the worlds. `time` is the city's own second. */
function view(
	world: WorldName,
	place: string,
	eye: V3,
	look: V3,
	{ goes, ...own }: Own,
	second = 3,
	time = 5
): View {
	const draft: Draft = {
		...{ id: `lens-${place}`, place, lasts: 10, layers: ALL, cues: [] },
		...own,
		keys: [{ eye, look }, ...(goes ? [goes] : [])]
	};
	return { world, shot: inherit(WORLDS[world], draft), second, time };
}

/** The traffic light the rain is filmed past, and the lamp the tram stops beside. */
const SIGNAL: V3 = [-700.74, 2.35, -348.03];
const LAMP: V3 = [682.29, 4.1, -65.2];

export const VIEWS: Record<string, View> = {
	/** A red man and the rain, and behind them only lights; two seconds later they are a street. */
	rain: view('rain-at-night', 'Lenbachplatz', [-700.47, 2.1, -351.42], [-703.94, 2.85, -331.72], {
		take: {
			lens: {
				mm: 85,
				focus: [
					[4, { at: SIGNAL }],
					[6, 120]
				]
			},
			glass: { drops: 0.35 }
		}
	}),
	/** From the seat of a tram that comes to a stop: a lamp stays, the street goes by behind it. */
	snow: view('snow-in-the-blue-hour', 'Thomas-Wimmer-Ring', [693.1, 2.2, -65.8], LAMP, {
		goes: { eye: [683.4, 2.2, -68.4], look: LAMP },
		take: { lens: { mm: 50, focus: { at: LAMP } } }
	}),
	/** A lamp at the shoulder; the houses are only a darker fog. */
	fog: view('fog-at-dawn', 'Marienplatz', [10.2, 1.9, 1.9], [-50, 13, 6], {
		take: { lens: { mm: 40, focus: { at: [4.3, 4, 0.63] } } }
	}),
	/** Past a lamp towards the tower while it strikes behind it. */
	storm: view(
		'storm-at-dusk',
		'Marienplatz',
		[38.6, 1.65, 36.8],
		[-90, 34, -44],
		{
			goes: { eye: [37.6, 1.65, 36.1], look: [-90, 34, -44] },
			take: { lens: { focus: { at: [33.69, 4, 35.22] } } }
		},
		3,
		20.62
	),
	/** Under the trees into the evening sun, the nearest trunk in focus. */
	leaves: view('leaves-by-water', 'Englischer Garten', [437.4, 1.6, -743], [417.4, 7.7, -744], {
		take: {
			lens: { mm: 50, focus: { at: [431.46, 3, -744.52] } },
			// Against the light under trees: opened by what the picture of 02:06 lacked in its shade.
			exposure: { stops: 0.7, held: 0 },
			carried: { how: 'shoulder' }
		}
	}),
	/** Everything sharp, to the mountains. */
	roofs: view('first-light', 'Over the Altstadt', [-330, 62, 40], [170, 62, -85], {}),
	/** Through a wet window: the street stands in every drop. */
	pane: view('rain-at-night', 'Lenbachplatz', [-700.47, 2.1, -345], [-703.94, 2.85, -325.3], {
		take: { lens: { mm: 50, focus: 0.3 }, glass: { drops: 1, pane: 0.3 } }
	})
};
