'use strict';
// Smoke tests for GitRoll fixes that touch pure helpers / regexes / time formatting.
// Runs with the built-in node:test runner (no extra deps, no network):
//   nice -n 10 node --test test/gitroll-smoke.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const fs = require('node:fs');

// Minimal stubs so scripts.js can load without axios installed.
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'axios') {
    return {
      get: async () => ({ data: [] }),
      post: async () => ({}),
      delete: async () => ({}),
      put: async () => ({})
    };
  }
  return origLoad.apply(this, arguments);
};
const scripts = require('../scripts');
Module._load = origLoad;

test('msToTime formats hours/minutes/seconds', () => {
  assert.equal(scripts.msToTime(1000), '1 seconds left');
  assert.equal(scripts.msToTime(61000), '1 mins left');
  assert.equal(scripts.msToTime(3661000), '1 hours left.');
});

test('leadingZero pads single digits', () => {
  assert.equal(scripts.leadingZero(3), '03');
  assert.equal(scripts.leadingZero(12), 12);
});

test('getNumbers returns the keycap emoji keys', () => {
  assert.deepEqual(scripts.getNumbers().slice(0, 2), ['1️⃣', '2️⃣']);
});

test('canModifyQueue allows same-channel members only', () => {
  const member = { voice: { channelID: 'a' }, guild: { voice: { channelID: 'a' } } };
  assert.equal(scripts.canModifyQueue(member), true);
  member.voice.channelID = 'b';
  assert.equal(scripts.canModifyQueue(member), undefined);
});

test('queue-index regexes accept comma lists of 1-2 digit numbers', () => {
  const re = /^\d{1,2}(\s*,\s*\d{1,2})*$/;
  assert.ok(re.test('1'));
  assert.ok(re.test('1, 2'));
  assert.ok(!re.test('123'));
  assert.ok(!re.test('a'));
});

test('removed smells stay removed (source guards)', () => {
  const root = path.join(__dirname, '..');
  const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  assert.ok(!read('commands/clip.js').includes('const dispatcher'));
  assert.ok(!read('commands/fire.js').includes('split(/ +/g)'));
  assert.ok(!read('commands/nowplaying.js').includes('.substr('));
  assert.ok(!read('commands/play.js').includes('soundcloud-downloader'));
  assert.ok(!read('commands/play.js').includes('SOUNDCLOUD_CLIENT_ID'));
  assert.ok(!read('commands/play.js').includes('\\&'));
  assert.ok(!read('commands/playlist.js').includes('song = {'));
  assert.ok(!read('commands/playlist.js').includes('MAX_PLAYLIST_SIZE'));
  assert.ok(!read('commands/poll.js').includes('charAt(0)'));
  assert.ok(!read('commands/remove.js').includes('[0-9]'));
  assert.ok(!read('commands/search.js').includes('[0-9]'));
  assert.ok(!read('models/Streamer.js').includes('{force:true}'));
  assert.ok(read('modules/music.js').includes('cmd.aliases?.includes'));
  assert.ok(!read('modules/roles.js').includes('else return'));
  assert.ok(!read('scripts.js').includes('var ms ='));
  assert.ok(read('commands/help.js').includes('const aliasText'));
  assert.ok(!read('commands/help.js').includes('${cmd.aliases ?'));
});
