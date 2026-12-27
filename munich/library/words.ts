// Words as people type them: any spelling, half of them wrong, German or English. And the other way
// round: names, colours and numbers from the code as people say them.

/** 'Föhre', 'Foehre', 'fohre' and 'FÖHRE' are one word, and so are 'Straße' and 'strasse'. */
export const fold = (text: string): string =>
	text
		.toLowerCase()
		.replaceAll('ß', 'ss')
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.replace(/([aou])e/g, '$1');

/** A name as part of an address: 'Äußere Ludwigsbrücke' is 'aeussere-ludwigsbruecke'. */
export const slug = (text: string): string =>
	text
		.toLowerCase()
		.replace(/[äöüß]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue' })[c] ?? 'ss')
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.replace(/[^\p{L}\p{N}]+/gu, '-')
		.replace(/^-|-$/g, '');

/** Endings off, so that a tree finds trees and 'Häuser' finds 'Haus'. Never fewer than four letters. */
export function stem(folded: string): string {
	const word = folded.length > 3 ? folded.replace(/(?<=s)es$|(?<![su])s$/, '') : folded;
	return word.replace(/^(.{4,}?)(ern|en|er|es|em|e)$/, '$1');
}

/** Hyphens go, so 'U-Bahn' is 'ubahn'; every other sign parts two words. */
export const split = (text: string): string[] =>
	fold(text)
		.replace(/(?<=\p{L})-(?=\p{L})/gu, '')
		.match(/[\p{L}\p{N}]+/gu) ?? [];

/** What says nothing when one looks for a thing. */
const EMPTY = new Set(
	split(
		`a an the of in on at to for with and or some something any that which is are all my me show find
		 der die das den dem des ein eine einen einem einer und oder mit im am an auf fur von zu zum zur
		 etwas was alle alles ist sind mir zeig zeige suche wo where`
	)
);
export const says = (words: string[]): string[] => {
	const kept = words.filter((w) => !EMPTY.has(w));
	return kept.length ? kept : words;
};

/**
 * Words for the same thing, one thing a line. This is a dictionary and no list of what exists: a
 * line for something the city does not have does no harm, and a missing one only costs a synonym.
 */
const SAME = `
tree Baum Bäume
lime linden Linde Lindenbaum Tilia
maple Ahorn Acer
plane Platane sycamore Platanus
chestnut Kastanie Rosskastanie horsechestnut Aesculus
robinia Robinie Akazie locust
hornbeam Hainbuche Weißbuche Carpinus
poplar Pappel Populus
spruce Fichte Tanne fir conifer Nadelbaum Picea
birch Birke Betula
cherry Kirsche Kirschbaum Prunus
pine Kiefer Föhre
bush shrub Busch Strauch Sträucher Gebüsch
clipped topiary geschnitten Formschnitt hedge Hecke
meadow Wiese
lawn Rasen
grass Gras
flower Blume Blüte blossom bloom
leaf leaves Laub Blatt Blätter foliage
bark Rinde Borke
tram Straßenbahn Trambahn streetcar lightrail trolley
bus Buses Busse Omnibus Linienbus
car Auto Pkw Wagen automobile Autos
compact Kleinwagen Kompaktwagen hatchback
estate Kombi stationwagon
suv Geländewagen
saloon Limousine sedan
van Transporter Lieferwagen Kastenwagen
bicycle bike cycle bicycles Fahrrad Rad Radl Velo cyclist Radfahrer
cargo Lastenrad cargobike
rickshaw Rikscha
carriage coach wagon Waggon Wagen
motorcycle Motorrad motorbike
underground subway metro UBahn tube
suburban SBahn
train Zug Züge Bahn railway
boat Boot Kahn Boote
rowing rowboat rowingboat Ruderboot rudern row oar Ruder
pedalo Tretboot pedalboat pedal treten
jetty pier Steg Anleger mooring Bootsverleih boathire
goose geese Gans Gänse Graugans greylag
duck Ente Stockente mallard
swan Schwan Höckerschwan
coot Blässhuhn
pigeon Taube
bird Vogel Vögel
animal Tier
dog Hund
lake See Teich pond Weiher
river Fluss Isar
stream Bach Eisbach brook
wave Welle surf surfing surfen
water Wasser
bridge Brücke
island Insel
beergarden Biergarten
snow Schnee verschneit snowy
ice Eis frozen
rain Regen rainy wet nass
sun Sonne sunny sunlight
cloud Wolke Wolken cloudy
fog Nebel mist haze Dunst
storm Gewitter Sturm thunder lightning Blitz
sky Himmel
weather Wetter
star Stern Sterne
mountain Berg Alpen Alps
winter
summer Sommer
spring Frühling Frühjahr
autumn fall Herbst
night Nacht dark dunkel
evening dusk Abend Dämmerung twilight sunset
morning Morgen dawn sunrise
light Licht
lamp Lampe Laterne streetlamp streetlight lantern Straßenlaterne Leuchte
candelabra Kandelaber
bench Sitzbank Parkbank Bank
bin wastebasket Abfalleimer Mülleimer Papierkorb trashcan
bollard Poller
postbox mailbox Briefkasten
column Litfaßsäule pillar Säule
shelter busshelter Wartehäuschen
stop Haltestelle busstop tramstop
signal trafficlight Ampel
table Tisch
chair Stuhl
parasol Sonnenschirm
umbrella Regenschirm Schirm
counter stall Marktstand Theke booth
tub planter Blumenkübel Kübel
lid manhole Gullydeckel Kanaldeckel
sign Schild
house building Haus Gebäude
facade Fassade
window Fenster
door Tür
roof Dach
shop store Laden Geschäft
wall Wand Mauer
brick Ziegel Backstein Klinker
plaster Putz render
stucco Stuck
tiles rooftile Dachziegel
copper Kupfer verdigris Grünspan
church Kirche
cathedral Dom
tower Turm
gate Tor Stadttor
townhall cityhall Rathaus
theatre theater opera Oper
palace Schloss Residenz
monument Denkmal statue memorial
maypole Maibaum
fountain Brunnen
market Markt
square Platz
street Straße road
park Garten garden
ground Boden floor
setts cobbles cobblestone Kopfsteinpflaster Pflaster paving
slabs Platten Gehwegplatten pavement sidewalk Gehweg
asphalt tarmac Teer
gravel Kies
sandstone Sandstein
limestone Kalkstein Muschelkalk
granite Granit
marble Marmor
stone Stein
wood timber Holz
oak Eiche
parquet Parkett
velvet Samt
glass Glas
people person Menschen Mensch Leute crowd pedestrian Fußgänger passerby
child Kind Kinder kid
pram stroller Kinderwagen
wheelchair Rollstuhl
clothes Kleidung Kleider clothing
walk walking gehen laufen
room interior inside Innenraum Raum Räume innen
beerhall Wirtshaus Brauhaus
station Bahnhof UBahnhof
stairs Treppe escalator Rolltreppe
film episode movie Folge Episode
camera shot Kamera Einstellung
material surface Oberfläche texture Werkstoff
shader
red Rot rote roter rotes
blue Blau blaue blauer
green Grün grüne grüner
yellow Gelb gelbe gelber
orange
brown Braun braune
white Weiß weiße weisser
black Schwarz schwarze
grey gray Grau graue
pink Rosa
purple violet Violett Lila
broken Kaputt defekt faulty fehlerhaft
waiting wartet unfinished unfertig
kept behalten archive Archiv old alt alte
today heute newest neueste current
`;

/** A wider word finds everything under it, only not as well as the thing's own name. */
const WIDER = `
vehicle Fahrzeug Verkehr traffic transport: tram bus car compact estate suv saloon van bicycle cargo motorcycle train underground suburban boat
animal Tier: bird dog goose duck swan coot pigeon
bird Vogel: goose duck swan coot pigeon
car: compact estate suv saloon van
train: underground suburban
boat: rowing pedalo
bicycle: cargo rickshaw
lamp: mast candelabra cluster hung
signal: signalarm
stop: shelter signh
station: signu signs
snow: winter
umbrella: rain
plant Pflanze: tree bush flower grass meadow lawn clipped
tree: lime maple plane chestnut robinia hornbeam poplar spruce birch cherry pine
furniture Möbel: bench bin bollard postbox column shelter table chair parasol tub
light: lamp candelabra sun
paving: setts slabs asphalt gravel
beergarden: chestnut
`;

const lines = (text: string) => text.trim().split('\n');
const known = (text: string): string[] => split(text).map(stem);

const groups = new Map<string, Set<string>>();
for (const line of lines(SAME)) {
	const all = known(line);
	for (const word of all)
		groups.set(word, new Set([...(groups.get(word) ?? []), ...all.filter((w) => w !== word)]));
}
const under = new Map<string, Set<string>>();
for (const line of lines(WIDER)) {
	const [wide, narrow] = line.split(':') as [string, string];
	const heads = known(wide).flatMap((w) => [w, ...(groups.get(w) ?? [])]);
	const inner = known(narrow).flatMap((w) => [w, ...(groups.get(w) ?? [])]);
	for (const head of heads) under.set(head, new Set([...(under.get(head) ?? []), ...inner]));
}

const NONE: ReadonlySet<string> = new Set();
/** Other words for the same, and what a wide word covers. Both take and give stems. */
export const same = (word: string): ReadonlySet<string> => groups.get(word) ?? NONE;
export const covers = (word: string): ReadonlySet<string> => under.get(word) ?? NONE;
export const DICTIONARY: readonly string[] = [...new Set([...groups.keys(), ...under.keys()])];

/** The words of a text as stems. Two words the dictionary knows as one, 'beer garden', are one more. */
export function stems(text: string): string[] {
	const words = split(text);
	const joined = words.slice(1).flatMap((word, i) => {
		const pair = stem(words[i]! + word);
		return groups.has(pair) ? [pair] : [];
	});
	return [...words.map(stem), ...joined];
}

/** Words that say how a thing is and not what it is: of a red tram the tram counts for more. */
const HOW = new Set(
	stems(
		`red orange yellow green blue violet pink brown beige white grey black dark light bright
		 spring summer autumn winter small large tall short long old new wide`
	)
);
export const isHow = (word: string): boolean =>
	HOW.has(word) || [...same(word)].some((other) => HOW.has(other));

/**
 * How many slips of the finger lie between two words: a letter wrong, missing, extra or swapped with
 * its neighbour. Gives up as soon as it is more than `most`.
 */
export function slips(a: string, b: string, most: number): number {
	if (Math.abs(a.length - b.length) > most) return most + 1;
	let [before, last] = [new Array<number>(b.length + 1), new Array<number>(b.length + 1)];
	for (let j = 0; j <= b.length; j++) last[j] = j;
	for (let i = 1; i <= a.length; i++) {
		const row = [i];
		let least = i;
		for (let j = 1; j <= b.length; j++) {
			const wrong = a[i - 1] === b[j - 1] ? 0 : 1;
			let cost = Math.min(last[j - 1]! + wrong, last[j]! + 1, row[j - 1]! + 1);
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
				cost = Math.min(cost, before[j - 2]! + 1);
			row.push(cost);
			least = Math.min(least, cost);
		}
		if (least > most) return most + 1;
		[before, last] = [last, row];
	}
	return last[b.length]!;
}

/** 'barkColour', 'signal_arm' and 'sendlinger-tor' as people write them. */
export function plain(key: string): string {
	const words = key
		.replace(/([a-z\d])([A-Z])/g, '$1 $2')
		.replace(/([a-z]{3})(\d)/g, '$1 $2')
		.replace(/[-_./]+/g, ' ')
		.trim();
	return (
		words.charAt(0).toUpperCase() +
		words.slice(1).replace(/ ([A-Z])(?=[a-z])/g, (m) => m.toLowerCase())
	);
}

export type Rgb = readonly [red: number, green: number, blue: number];
/** Reads '#6d6257' and 0x6d6257. */
export function rgbOf(colour: unknown): Rgb | null {
	const n =
		typeof colour === 'string' && /^#[\da-f]{6}$/i.test(colour)
			? Number.parseInt(colour.slice(1), 16)
			: typeof colour === 'number' && Number.isInteger(colour) && colour >= 0 && colour <= 0xffffff
				? colour
				: null;
	return n === null ? null : [n >> 16, (n >> 8) & 255, n & 255];
}

const HUES: readonly [upTo: number, name: string][] = [
	[14, 'red'],
	[36, 'orange'],
	[68, 'yellow'],
	[165, 'green'],
	[255, 'blue'],
	[300, 'purple'],
	[338, 'pink'],
	[360, 'red']
];
/** The one word most people would say, seen in daylight. */
export function colourWord([r, g, b]: Rgb): string {
	const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
	const strong = high ? (high - low) / high : 0;
	if (high < 38) return 'black';
	if (strong < 0.13) return low > 205 ? 'white' : 'grey';
	const span = high - low;
	const sixth =
		high === r ? ((g - b) / span + 6) % 6 : high === g ? (b - r) / span + 2 : (r - g) / span + 4;
	const hue = sixth * 60;
	// Dark orange is what we call brown, and pale orange is the colour of sand and plaster.
	if (hue > 8 && hue < 48 && (high < 175 || strong < 0.45)) return strong < 0.3 ? 'beige' : 'brown';
	return HUES.find(([upTo]) => hue < upTo)![1];
}

const short = (n: number): string =>
	Math.abs(n) >= 10_000
		? Math.round(n).toLocaleString('en-US')
		: String(Number(n.toPrecision(Math.abs(n) >= 100 ? 4 : 3)));

/** 'a third more', 'half', 'twice': how a number changed, as one would tell it. */
export function change(was: number, is: number): string {
	if (was === is) return 'the same';
	if (was === 0) return `from nothing to ${short(is)}`;
	if (is === 0) return 'to nothing';
	if (was * is < 0) return 'to the other side of zero';
	const share = is / was;
	if (share >= 1.95) return `${short(Math.round(share * 10) / 10)} times as much`;
	if (share <= 0.55 && share >= 0.45) return 'half';
	if (share < 0.45) return `${short(share * 100)} % of what it was`;
	const by = Math.abs(share - 1) * 100;
	const word = share > 1 ? 'more' : 'less';
	return by < 1 ? `a touch ${word}` : `${Math.round(by)} % ${word}`;
}

/** 'lighter', 'redder': how a colour changed. */
export function shift(was: Rgb, is: Rgb): string {
	const mean = (c: Rgb) => (c[0] + c[1] + c[2]) / 3;
	const light = mean(is) - mean(was);
	const words: string[] = [];
	if (Math.abs(light) > 6) words.push(light > 0 ? 'lighter' : 'darker');
	const names = ['redder', 'greener', 'bluer'] as const;
	const more = names.map((name, i) => [is[i]! - was[i]! - light, name] as const);
	const [most, name] = more.reduce((a, b) => (b[0] > a[0] ? b : a));
	if (most > 5) words.push(name);
	return words.join(' and ') || 'nearly the same';
}

export { short };
