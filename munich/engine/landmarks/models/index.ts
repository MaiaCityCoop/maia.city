// Every landmark, in the order a resident would miss them.
import { FAMOUS } from '../famous';
import { altesRathaus } from './altes-rathaus';
import { asamkirche } from './asamkirche';
import { feldherrnhalle } from './feldherrnhalle';
import { frauenkirche } from './frauenkirche';
import { heiliggeist } from './heiliggeist';
import { isartor } from './isartor';
import { karlstor } from './karlstor';
import { koenigsbau } from './koenigsbau';
import { dianatempel, maibaum } from './markt';
import { marienplatz } from './marienplatz';
import { maxJoseph } from './max-joseph';
import type { Model } from './model';
import { nationaltheater } from './nationaltheater';
import { peter } from './peter';
import { rathaus, rathausWings, rathausYards } from './rathaus';
import { sendlingerTor } from './sendlinger';
import { siegestor } from './siegestor';
import { staatskanzlei } from './staatskanzlei';
import { theatiner } from './theatiner';

export const MODELS: readonly Model[] = [
	frauenkirche,
	rathaus,
	rathausWings,
	rathausYards,
	peter,
	theatiner,
	altesRathaus,
	marienplatz,
	feldherrnhalle,
	isartor,
	sendlingerTor,
	karlstor,
	nationaltheater,
	koenigsbau,
	maxJoseph,
	heiliggeist,
	asamkirche,
	maibaum,
	dianatempel,
	siegestor,
	staatskanzlei,
	...FAMOUS.flatMap(({ model, beside = [] }) => [model, beside].flat())
];
