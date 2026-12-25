import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const localesDir = path.resolve('src/i18n/locales');
const en = JSON.parse(fs.readFileSync(path.join(localesDir, 'en.json'), 'utf8'));
const hi = JSON.parse(fs.readFileSync(path.join(localesDir, 'hi.json'), 'utf8'));
const mr = JSON.parse(fs.readFileSync(path.join(localesDir, 'mr.json'), 'utf8'));

function flattenKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, full));
    } else {
      keys.push([full, v]);
    }
  }
  return keys;
}

test('en, hi, and mr locale files have 100% key parity and non-empty values', () => {
  const enEntries = flattenKeys(en);
  const hiMap = new Map(flattenKeys(hi));
  const mrMap = new Map(flattenKeys(mr));

  assert.equal(hiMap.size, enEntries.length, 'hi.json key count mismatch');
  assert.equal(mrMap.size, enEntries.length, 'mr.json key count mismatch');

  for (const [key, enVal] of enEntries) {
    assert.ok(typeof enVal === 'string' && enVal.trim().length > 0, `Empty en key: ${key}`);
    const hiVal = hiMap.get(key);
    const mrVal = mrMap.get(key);
    assert.ok(typeof hiVal === 'string' && hiVal.trim().length > 0, `Missing/empty hi key: ${key}`);
    assert.ok(typeof mrVal === 'string' && mrVal.trim().length > 0, `Missing/empty mr key: ${key}`);
  }
});
