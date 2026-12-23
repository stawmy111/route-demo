// Run with: node tests.js
import assert from 'node:assert/strict';
import { rings, km, evaluateRisk } from './data.js';

// 1. Ring calculations
assert.deepEqual(rings('child', 'rural', 'm'), [[40, 0.5], [60, 0.7], [80, 2]]);
assert.deepEqual(rings('dementia', 'urban', 'f'), [[50, 1.7], [70, 4], [90, 8.7]]);
assert.deepEqual(rings('adult', 'urban', 'f'), [[25, 1], [50, 1.1], [75, 3]]);

// 2. Distance helper sanity check (~1 deg lat ~= 111 km)
const d = km(51.0, -2.5, 52.0, -2.5);
assert.ok(d > 110 && d < 112, `Expected ~111 km, got ${d}`);

// 3. Risk threshold evaluation
assert.equal(evaluateRisk(0, 0).level, 'low');
assert.equal(evaluateRisk(0, 1).level, 'medium');
assert.equal(evaluateRisk(0, 3).level, 'medium');
assert.equal(evaluateRisk(0, 4).level, 'high');
assert.equal(evaluateRisk(1, 0).level, 'high');

console.log('All Missing Person Planner unit tests passed!');
