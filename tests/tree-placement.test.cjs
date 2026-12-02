const test = require('node:test');
const assert = require('node:assert/strict');
const {hasTreeClearance} = require('../simulater/tree-placement.js');

test('a tree trunk outside the wall is rejected if its crown reaches the roof', () => {
  const roof = {x: 15, z: 87, width: 6, depth: 7};
  assert.equal(hasTreeClearance(8.3, 87, 2.5, [roof]), false);
  assert.equal(hasTreeClearance(8.3, 96.5, 2.5, [roof]), true);
});

test('trees in clear parts of a park can remain', () => {
  const fountain = {x: 27, z: 29.5, radius: 2.6};
  assert.equal(hasTreeClearance(39, 44.5, 3, [fountain]), true);
});
