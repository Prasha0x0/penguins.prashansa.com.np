import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../src/index.mjs';
test('singular address preserves the encoded path and query', () => {
  const path = '/paper/a%20b?q=Adelie&q=Gentoo';
  const response = worker.fetch(new Request('http://penguin.prashansa.com.np' + path));
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), 'https://penguins.prashansa.com.np' + path);
});
