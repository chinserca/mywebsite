const test = require('node:test');
const assert = require('node:assert/strict');
const {blocksMotion, obstacleTop} = require('../simulater/city-collision.js');

const wall = {x: 0, z: 0, width: 4, depth: 7, height: 20};

test('a drone overlapping the wall margin can back out', () => {
  assert.equal(blocksMotion([wall], 4.8, 0, 4.9, 10, 0), false);
  assert.equal(blocksMotion([wall], 4.8, 0, 4.7, 10, 0), true);
});

test('a wall stops inward movement while leaving the parallel axis open', () => {
  assert.equal(blocksMotion([wall], 5.1, 0, 4.9, 10, 0), true);
  assert.equal(blocksMotion([wall], 5.1, 0, 5.1, 10, 2), false);
  assert.equal(blocksMotion([wall], 5.1, 0, 4.9, 21, 0), false);
});

test('sloped roof collision follows the visible height', () => {
  const roof = {...wall, height: 23, gableBase: 20};
  assert.equal(obstacleTop(roof, 2), 21.5);
  assert.equal(blocksMotion([roof], 5.1, 0, 3.9, 22, 0), false);
});

test('descending beside a wall permits parallel movement inside its clearance margin', () => {
  assert.equal(blocksMotion([wall], 4.7, 0, 4.7, 21, 1), false);
  assert.equal(blocksMotion([wall], 4.7, 0, 4.7, 19, 1), false);
  assert.equal(blocksMotion([wall], 4.7, 0, 3.9, 19, 1), true);
});

test('a drone can enter a real doorway while the facade and lintel remain solid', () => {
  const {entranceWalls}=require('../simulater/city-collision.js');
  const walls=entranceWalls({x:0,z:0,width:8,depth:10,height:20});
  assert.equal(blocksMotion(walls,0,11.5,0,2,9.9),false);
  assert.equal(blocksMotion(walls,0,8,0,2,10.1),false);
  assert.equal(blocksMotion(walls,0,11.5,0,4.2,9.9),true);
  assert.equal(blocksMotion(walls,4,11.5,4,2,9.9),true);
  assert.equal(blocksMotion(walls,0,-11.5,0,2,-9.9),true);
});
