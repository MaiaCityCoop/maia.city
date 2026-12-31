// The Solarpunk League: who is nominated this month, for what, and how many likes their short has.
// The votes are samples until the numbers come from the platforms themselves.
/// <reference types="vite/client" />
import air from '../assets/league/air.webp';
import city from '../assets/league/city.webp';
import garden from '../assets/league/garden.webp';
import hall from '../assets/league/hall.webp';
import planet from '../assets/league/planet.webp';
import sand from '../assets/league/sand.webp';
import sky from '../assets/league/sky.webp';

export const PICTURES = { city, garden, hall };
export const MONTH = 'December 2026';

/** What a startup is good for, after the UN's goals: each checks up to three. */
export const CATEGORIES = {
	energy: 'Clean energy',
	food: 'Food & soil',
	water: 'Water',
	homes: 'Homes & cities',
	nature: 'Nature & oceans',
	health: 'Health & care',
	learning: 'Learning',
	making: 'Circular making',
	moving: 'Moving around',
	work: 'Fair work & money',
	community: 'Community & democracy',
	climate: 'Climate repair'
} as const;
export type Category = keyof typeof CATEGORIES;
export const MOST = 3;

export const PLATFORMS = ['YouTube', 'Instagram', 'TikTok', 'LinkedIn', 'X'] as const;

export type Founder = {
	id: string;
	/** As one calls them. */
	short: string;
	names: string;
	/** Not everybody we portray stands for a company. */
	startup?: string;
	country: string;
	title: string;
	cover: string;
	/** The world behind their page. */
	picture: string;
	line: string;
	/** What their innovation is, in one sentence of at most twelve words. */
	what: string;
	brief: string[];
	categories: Category[];
	/** Likes, in the order of PLATFORMS. */
	likes: number[];
	/** Where what we say about them can be read: its name and address. */
	sources: [string, string][];
};

export const FOUNDERS: Founder[] = [
	{
		...{ id: 'sand', short: 'Tommi & Markku', names: 'Tommi Eronen and Markku Ylönen' },
		...{ startup: 'Polar Night Energy', country: 'Finland', title: 'They buried the sun' },
		...{ cover: sand, picture: hall, line: 'Spare sun and wind, kept as heat in sand.' },
		what: 'Towers of sand that store surplus wind and sun as heat.',
		brief: [
			'When there is more wind and sun than anybody needs, they turn it into heat and keep it in a tower of hot sand or crushed stone.',
			'Since 2025 the largest one warms the town of Pornainen: a full tower lasts about a week in winter, and almost a month in summer.'
		],
		categories: ['energy', 'homes', 'climate'],
		likes: [4120, 6310, 8840, 1260, 540],
		sources: [
			['Polar Night Energy', 'https://polarnightenergy.com/news'],
			['Finland.fi', 'https://finland.fi/?p=114147'],
			[
				'pv magazine',
				'https://www.pv-magazine.com/2025/06/11/worlds-largest-1-mw-100-mwh-sand-battery-commissioned-in-finland/'
			]
		]
	},
	{
		...{ id: 'air', short: 'Pasi & Juha-Pekka', names: 'Pasi Vainikka and Juha-Pekka Pitkänen' },
		...{ startup: 'Solar Foods', country: 'Finland', title: 'They harvested the air' },
		...{ cover: air, picture: city, line: 'Food, grown out of thin air.' },
		what: 'Protein flour grown from air, clean electricity and a tiny microbe.',
		brief: [
			'They feed a tiny microbe with carbon dioxide, and with hydrogen made from water and clean electricity. It grows into a golden flour that is rich in protein.',
			'No field and no animal is needed for it, so forests can stay forests.'
		],
		categories: ['food', 'nature', 'climate'],
		likes: [5230, 9470, 12180, 1910, 760],
		sources: [
			['Solar Foods', 'https://solarfoods.com/about-us/'],
			['Aalto University', 'https://aalto.fi/en/innovation-portfolio/solar-foods'],
			['Reason', 'https://reason.com/2025/09/13/making-food-out-of-thin-air/']
		]
	},
	{
		...{ id: 'planet', short: 'Tim & Jack', names: 'Tim Latimer and Jack Norbeck' },
		...{ startup: 'Fervo Energy', country: 'United States', title: 'They plugged in the planet' },
		...{ cover: planet, picture: city, line: 'Power from the heat under our feet.' },
		what: 'Round-the-clock power from hot rock, reached with oil-field drilling.',
		brief: [
			'They took the drilling of the oil fields and point it at something better: hot rock, deep below us. Their first big plant, in Utah, has fed the grid since 2026.',
			'Water goes down cold and comes up hot, and makes electricity by day and by night, in any weather.'
		],
		categories: ['energy', 'work', 'climate'],
		likes: [4810, 7020, 9650, 2240, 910],
		sources: [
			['Fervo Energy', 'https://ir.fervoenergy.com/corporate-governance/management-team'],
			[
				'NPR',
				'https://www.npr.org/2024/10/15/nx-s1-5035523/petroleum-drilling-technology-carbon-free-power'
			],
			['Wikipedia', 'https://en.wikipedia.org/wiki/Fervo_Energy']
		]
	},
	{
		...{ id: 'sky', short: 'Omar Yaghi', names: 'Omar Yaghi' },
		...{ country: 'Amman, Jordan', title: 'The child who drank the sky' },
		...{ cover: sky, picture: hall, line: 'Water, out of dry desert air.' },
		what: 'Crystals that pull drinking water out of dry desert air.',
		brief: [
			'As a child in Amman he fetched the family’s water, which came only once every week or two. He became a chemist.',
			'His crystals catch water from the air, even in a desert, and give it back with nothing but the warmth of the sun. In 2025 he shared the Nobel Prize in Chemistry.'
		],
		categories: ['water', 'health', 'community'],
		likes: [5010, 8230, 10940, 1720, 830],
		sources: [
			['Nobel Prize', 'https://www.nobelprize.org/prizes/chemistry/2025/yaghi/facts/'],
			[
				'UC Berkeley',
				'https://news.berkeley.edu/2025/10/08/uc-berkeleys-omar-yaghi-shares-2025-nobel-prize-in-chemistry/'
			],
			[
				'The National',
				'https://www.thenationalnews.com/news/europe/2025/10/08/us-jordanian-scientist-omar-yaghi-shares-nobel-chemistry-prize-for-work-helping-capture-water-from-desert-air'
			]
		]
	}
];

/** What stands below the name: the startup if there is one, and where they are from. */
export const fromOf = ({ startup, country }: Founder) =>
	[startup, country].filter(Boolean).join(', ');
export const founderOf = (id: string) => FOUNDERS.find((f) => f.id === id);
export const votesOf = ({ likes }: Pick<Founder, 'likes'>) => likes.reduce((a, b) => a + b, 0);

/** Live is read by strangers: no sample numbers there, so no places either, until likes are real. */
export const votesIn = (env: string) => env !== 'live';

export const FOOTNOTE =
	'Independent portrait based on public sources, not affiliated with or endorsed by the founders.';
/** What stands at the foot of the League. Without a vote nothing is ranked, so it does not say so. */
export const footnote = (open: boolean) =>
	open ? `Ranked by community vote. ${FOOTNOTE}` : FOOTNOTE;

/** Most likes first. `share`: of what the first has. */
export function ranked(founders: Founder[]) {
	const all = founders.map((founder) => ({ founder, votes: votesOf(founder) }));
	all.sort((a, b) => b.votes - a.votes);
	const most = Math.max(all[0]?.votes ?? 0, 1);
	return all.map((entry, i) => ({ ...entry, place: i + 1, share: entry.votes / most }));
}

/** How many shorts stand side by side, always. */
export const SHORTS = 4;
/** The shorts to watch next, most likes first, without the one on the page. */
export const shorts = (founders: Founder[], not?: string) =>
	ranked(founders)
		.map((e) => e.founder)
		.filter((f) => f.id !== not)
		.slice(0, SHORTS);

/** Checks a category, or takes it off again; a fourth is not taken. */
export function picked(chosen: Category[], one: Category): Category[] {
	if (chosen.includes(one)) return chosen.filter((c) => c !== one);
	return chosen.length < MOST ? [...chosen, one] : chosen;
}
