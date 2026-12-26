import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_BOT_NAME, DEMO_MESSAGES, buildDemoReply } from '../public/shared/demo.js';

test('demo data uses generic example people only', () => {
  assert.equal(DEMO_BOT_NAME, 'Jordan Lee');
  assert.ok(DEMO_MESSAGES.length >= 3);
  const authors = new Set(DEMO_MESSAGES.map((message) => message.author));
  assert.deepEqual([...authors].sort(), ['Alex Morgan', 'Jordan Lee']);
});

test('demo replies greet, explain, or echo', () => {
  assert.match(buildDemoReply('Alex Morgan', 'Hello there'), /^Hey Alex Morgan! /);
  assert.match(buildDemoReply('', 'hi'), /^Hey there! /);
  assert.match(buildDemoReply('Alex Morgan', 'How do I start the server?'), /Node\.js server/);
  assert.match(buildDemoReply('Alex Morgan', 'Testing 123'), /^Demo echo: "Testing 123"/);
});

test('demo echo keeps very long messages readable', () => {
  const reply = buildDemoReply('Alex Morgan', 'a'.repeat(500));
  assert.ok(reply.length < 400);
  assert.match(reply, /…/);
});
