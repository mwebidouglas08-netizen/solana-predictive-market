// This must execute built JavaScript in raw Node, not tsx/a bundler.
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const env = { ...process.env };
delete env.SUPABASE_URL;
delete env.SUPABASE_SERVICE_ROLE_KEY;
const run = spawnSync(process.execPath, ['services/indexer/dist/index.js'], { env, encoding: 'utf8', timeout: 10000 });
assert.equal(run.error, undefined);
assert.equal(run.status, 1);
assert.match(run.stderr, /Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY/);
assert.doesNotMatch(run.stderr, /SyntaxError|ERR_REQUIRE_ESM|Named export/);
console.log('Built indexer starts in Node and reaches its credential guard (no network or writes).');
