import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VERSIO_APP } from '../js/actualitzacio.js';

test('versio.txt coincideix amb la versió de l\'app', () => {
  assert.equal(readFileSync(new URL('../versio.txt', import.meta.url), 'utf8').trim(), VERSIO_APP);
});
