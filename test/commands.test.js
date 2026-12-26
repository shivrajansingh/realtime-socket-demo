import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HELP_TOPICS,
  MAX_COMMAND_LENGTH,
  MAX_HISTORY_ITEMS,
  clearHistory,
  createHistoryStore,
  getHistory,
  normalizeText,
  runCommand,
} from '../public/shared/commands.js';

test('normalizeText trims, collapses whitespace, and truncates', () => {
  assert.equal(normalizeText('  hello   world  '), 'hello world');
  assert.equal(normalizeText(42), '');
  assert.equal(normalizeText('abcdefghij', 6), 'abcde…');
  assert.equal(normalizeText('short', 20), 'short');
});

test('help lists every topic', () => {
  const store = createHistoryStore();
  const response = runCommand(store, 'client-1', 'help');
  assert.equal(response.type, 'list');
  assert.equal(response.ordered, false);
  assert.equal(response.items.length, HELP_TOPICS.length);
  assert.deepEqual(response.items[0], { label: 'help', text: HELP_TOPICS[0].description });
});

test('help <topic> returns a single topic or an unknown-topic hint', () => {
  const store = createHistoryStore();
  const known = runCommand(store, 'client-1', 'help history -c');
  assert.equal(known.type, 'text');
  assert.match(known.text, /^history -c: /);

  const unknown = runCommand(store, 'client-1', 'help nope');
  assert.equal(unknown.type, 'text');
  assert.match(unknown.text, /Unknown help topic "nope"/);
});

test('history records commands newest first and clears on demand', () => {
  const store = createHistoryStore();
  assert.match(runCommand(store, 'client-1', 'history').text, /No command history yet/);

  runCommand(store, 'client-1', 'help');
  runCommand(store, 'client-1', 'ping');
  runCommand(store, 'client-2', 'help');

  const history = runCommand(store, 'client-1', 'history');
  assert.equal(history.type, 'list');
  assert.equal(history.ordered, true);
  assert.deepEqual(
    history.items.map((item) => item.text),
    ['ping', 'help'],
  );

  const cleared = runCommand(store, 'client-1', 'history -c');
  assert.deepEqual(cleared, { type: 'text', text: 'History cleared' });
  assert.deepEqual(getHistory(store, 'client-1'), []);
  assert.deepEqual(getHistory(store, 'client-2'), ['help']);
});

test('clear returns a clear instruction and ping answers pong', () => {
  const store = createHistoryStore();
  assert.deepEqual(runCommand(store, 'client-1', 'clear'), { type: 'clear' });
  assert.deepEqual(runCommand(store, 'client-1', 'PING'), { type: 'text', text: 'pong' });
});

test('unknown and empty commands produce readable feedback', () => {
  const store = createHistoryStore();
  assert.match(runCommand(store, 'client-1', '   ').text, /Type a command/);
  const unknown = runCommand(store, 'client-1', '<script>alert(1)</script>');
  assert.equal(unknown.type, 'text');
  assert.match(unknown.text, /is not a command/);
});

test('history is bounded and commands are length limited', () => {
  const store = createHistoryStore();
  for (let index = 0; index < MAX_HISTORY_ITEMS + 5; index += 1) {
    runCommand(store, 'client-1', `ping ${index}`);
  }
  const entries = getHistory(store, 'client-1');
  assert.equal(entries.length, MAX_HISTORY_ITEMS);

  const longCommand = 'x'.repeat(MAX_COMMAND_LENGTH + 50);
  const response = runCommand(store, 'client-1', longCommand);
  assert.ok(response.text.length <= MAX_COMMAND_LENGTH + 60);

  clearHistory(store, 'client-1');
  assert.equal(store.has('client-1'), false);
});
