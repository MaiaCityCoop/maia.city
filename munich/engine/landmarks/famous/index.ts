// The famous buildings of the second round, one file each: the model, the ground on the map it
// fills, and the heights it is known for. A new one is an import and a line in the list.
import type { Model } from '../models/model';
import type { Patch } from '../patch';
import { akademie } from './akademie';
import { buergersaal } from './buergersaal';
import { justizpalast } from './justizpalast';
import { karlstorhaus } from './karlstorhaus';
import { rondellNord, rondellSued } from './rondell';
import { michael } from './michael';
import { oberpollinger } from './oberpollinger';
import { paul } from './paul';
import { regierung } from './regierung';
import { residenz } from './residenz';
import { ruffini } from './ruffini';
import { staatsbibliothek } from './staatsbibliothek';
import { propylaeen } from './propylaeen';
import { lukas } from './lukas';
import { ludwigskirche } from './ludwigskirche';
import { universitaet } from './universitaet';
import { schalenbrunnen } from './schalenbrunnen';
import { glyptothek } from './glyptothek';
import { antikensammlungen } from './antikensammlungen';
import { gaertnerplatz } from './gaertnerplatz';
import { pinakothek } from './pinakothek';

export type Famous = {
	model: Model;
	/** A house next door on the same patch, near and far by itself; its name begins like the model's. */
	beside?: Model;
	/** Its name is how the model's name begins. */
	patch: Patch;
	/** Published heights over the ground, and where the tip is: gates/landmarks.test.ts measures. */
	tips?: readonly { metres: number; x: number; z: number; within: number }[];
};

export const FAMOUS: readonly Famous[] = [
	justizpalast,
	rondellNord,
	rondellSued,
	karlstorhaus,
	akademie,
	buergersaal,
	michael,
	oberpollinger,
	paul,
	staatsbibliothek,
	residenz,
	propylaeen,
	lukas,
	ludwigskirche,
	universitaet,
	schalenbrunnen,
	glyptothek,
	antikensammlungen,
	gaertnerplatz,
	pinakothek,
	ruffini,
	regierung
];
