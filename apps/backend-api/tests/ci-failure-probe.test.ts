import assert from 'node:assert/strict';
import { test } from 'node:test';
test('temporary CI failure propagation probe', () => assert.fail('intentional issue #4 CI probe'));
