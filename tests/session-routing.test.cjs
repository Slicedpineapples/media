const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const code = fs.readFileSync(require('node:path').join(__dirname, '../public/js/session-routing.js'), 'utf8');
const validToken = () => `header.${Buffer.from(JSON.stringify({ username: 'test', exp: Date.now() / 1000 + 3600 })).toString('base64url')}.signature`;
function run(path, token) {
  const data = new Map([['currentFolder', 'Projects/Nested']]);
  if (token) data.set('token', token);
  const listeners = {}, redirects = [], style = {};
  vm.runInNewContext(code, {
    localStorage: { getItem: key => data.get(key) || null, removeItem: key => data.delete(key) },
    window: { location: { pathname: path, replace: url => redirects.push(url) }, addEventListener: (event, callback) => { listeners[event] = callback; } },
    document: { documentElement: { style } }, atob, Date, Number,
  });
  return { data, listeners, redirects, style };
}
test('signed-in landing visits redirect to the dashboard root', () => {
  for (const path of ['/', '/index.html']) {
    const state = run(path, validToken());
    assert.deepEqual(state.redirects, ['/dashboard']);
    assert.equal(state.data.has('currentFolder'), false);
    assert.equal(state.style.visibility, 'hidden');
    assert.equal(state.data.has('token'), true);
  }
});
test('browser Back restores session routing from the page cache', () => {
  const state = run('/');
  assert.deepEqual(state.redirects, []);
  state.data.set('token', validToken());
  state.listeners.pageshow({ persisted: true });
  assert.deepEqual(state.redirects, ['/dashboard']);
  assert.equal(state.data.has('currentFolder'), false);
});
test('existing dashboard visits preserve the open folder', () => {
  const state = run('/dashboard', validToken());
  state.listeners.pageshow({ persisted: true });
  assert.deepEqual(state.redirects, []);
  assert.equal(state.data.get('currentFolder'), 'Projects/Nested');
});
test('signed-out dashboard history entries return to sign-in', () => {
  const state = run('/dashboard', validToken());
  state.data.delete('token');
  state.listeners.pageshow({ persisted: true });
  assert.deepEqual(state.redirects, ['/']);
});
test('invalid and expired sessions can reach sign-in without redirect loops', () => {
  const expired = `h.${Buffer.from(JSON.stringify({ exp: 1 })).toString('base64url')}.s`;
  for (const token of ['invalid', expired, 'h.bnVsbA.s']) {
    const state = run('/', token);
    assert.deepEqual(state.redirects, []);
    assert.equal(state.data.has('token'), false);
    assert.equal(state.style.visibility, '');
  }
  assert.deepEqual(run('/dashboard').redirects, ['/']);
});
test('sign-out in another tab rechecks dashboard access', () => {
  const state = run('/dashboard', validToken());
  state.data.delete('token');
  state.listeners.storage({ key: 'token' });
  assert.deepEqual(state.redirects, ['/']);
});
