// The famous towers and streets against published numbers.
import { test } from 'bun:test';
import { hold } from './faults';
import { towers, widths } from './measures';

test('towers are as high as published', () => hold('towers of a wrong height', towers()));
test('streets are as wide as streets are', () => hold('streets of a wrong width', widths()));
