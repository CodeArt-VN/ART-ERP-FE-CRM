import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(__dirname, 'outlet-filter.util.ts'), 'utf8');
const { code } = transformSync(source, { loader: 'ts', format: 'esm' });
const mod = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const { mapOutletNameFilterToCustomerName, nextIsPersonalFilter, formatOutletAddressLine, hasOutletAddressContent } = mod;

const mapped = mapOutletNameFilterToCustomerName({ Name: 'abc', Code: 'X' });
assert.equal(mapped.CustomerName, 'abc');
assert.equal(mapped.Name, undefined);
assert.equal(mapped.Code, 'X');

assert.equal(nextIsPersonalFilter(undefined), true);
assert.equal(nextIsPersonalFilter(true), false);
assert.equal(nextIsPersonalFilter(false), '');
assert.equal(nextIsPersonalFilter(''), true);

assert.equal(formatOutletAddressLine({}), '');
assert.equal(formatOutletAddressLine({ AddressLine1: '', Ward: '  ', District: null }), '');
assert.equal(formatOutletAddressLine({ AddressLine1: '123', Ward: '', District: '' }), '123');
assert.equal(formatOutletAddressLine({ AddressLine1: '123', Ward: 'P.1', District: '' }), '123, P.1');
assert.equal(formatOutletAddressLine({ AddressLine1: '', Ward: '', District: 'Q.1' }), 'Q.1');
assert.equal(formatOutletAddressLine({ AddressLine1: '123', Ward: 'P.1', District: 'Q.1' }), '123, P.1, Q.1');
assert.equal(hasOutletAddressContent({}), false);
assert.equal(hasOutletAddressContent({ Phone1: '090' }), true);
assert.equal(hasOutletAddressContent({ AddressLine1: '123' }), true);

console.log('outlet-filter.util.spec.mjs: ok');
