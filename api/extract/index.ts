// I-374: extraction's one door: plan a link, extract it (./ingest), and the network's error (./net).
export { ADAPTERS, extract, plan, withoutTracking, type Extracted, type Plan } from './ingest';
export { NetError, guardedGet, type Fetched, type Get } from './net';
export { getTranscriber } from './supadata';
