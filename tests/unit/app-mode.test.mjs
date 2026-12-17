// Unit tests for when the phone-app design applies (src/lib/app-mode.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appModeFrom, previewChoice } from '../../src/lib/app-mode.ts';

test('only the installed app on a phone-sized screen gets the app design', () => {
  assert.equal(appModeFrom({ installed: true, width: 390 }), true);
  assert.equal(appModeFrom({ installed: true, width: 1023 }), true);
  assert.equal(appModeFrom({ installed: true, width: 1024 }), false, 'installed on a computer keeps the website');
  assert.equal(appModeFrom({ installed: false, width: 390 }), false, 'a phone browser keeps the website');
  assert.equal(appModeFrom({ installed: false, width: 1440 }), false);
});

test('?app=1 turns the preview on, ?app=0 off, anything else leaves it', () => {
  assert.equal(previewChoice('?app=1'), true);
  assert.equal(previewChoice('?tab=x&app=0'), false);
  assert.equal(previewChoice('?app=yes'), null);
  assert.equal(previewChoice(''), null);
});
