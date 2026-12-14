// I-374: the pure code both layers read: a model's types, labels and rules, with no imports, so the
// UI may import this index (G-246) and the API imports nothing of a higher layer (G-247). Nothing
// here reaches data, a package or another file outside api/shared; that is measured.
export * from './accounts';
export * from './artifact-group';
export * from './content';
export * from './skills';
export * from './task';
export * from './waiting';
export * from './intent-column';
export * from './review';
export type { CheckResult, IntentChecks } from './intent-checks';
