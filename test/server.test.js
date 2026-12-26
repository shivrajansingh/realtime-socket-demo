import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { io as createClient } from 'socket.io-client';
import { GREETING, createRealtimeServer } from '../server/index.js';

async function startServer(t, options = {}) {
  const instance = createRealtimeServer({ corsOrigin: '', socketUrl: '', ...options });
  instance.httpServer.listen(0, '127.0.0.1');
  await once(instance.httpServer, 'listening');
  const { port } = instance.httpServer.address();

  t.after(async () => {
    await instance.io.close();
  });

  return { ...instance, port, url: `http://127.0.0.1:${port}` };
}

function waitFor(socket, event, predicate = () => true, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      reject(new Error(`Timed out waiting for "${event}"`));
    }, timeoutMs);

    function onEvent(payload) {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, onEvent);
      resolve(payload);
    }

    socket.on(event, onEvent);
  });
}

async function openClient(t, url) {
  const socket = createClient(url, {
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
    autoConnect: false,
  });
  t.after(() => socket.close());

  const greeting = waitFor(socket, 'thetest');
  const connected = new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
  socket.connect();
  await connected;

  return { socket, greeting: await greeting };
}

function httpGet(url, headers = {}) {
  return fetch(url, { headers });
}

test('serves the static client, health check, and runtime config', async (t) => {
  const { url } = await startServer(t);

  const page = await httpGet(`${url}/`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<title>Realtime Socket Demo<\/title>/);
  assert.equal(page.headers.get('x-powered-by'), null);
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');

  const health = await (await httpGet(`${url}/healthz`)).json();
  assert.equal(health.status, 'ok');

  const runtimeConfig = await (await httpGet(`${url}/config.js`)).text();
  assert.match(runtimeConfig, /"live":true/);

  const missing = await httpGet(`${url}/does-not-exist`);
  assert.equal(missing.status, 404);
});

test('greets new clients and acknowledges click events', async (t) => {
  const { url } = await startServer(t);
  const { socket, greeting } = await openClient(t, url);

  assert.deepEqual(greeting, { description: GREETING });

  const reply = waitFor(socket, 'message');
  socket.emit('onclick', { title: 'Hello there' });
  assert.deepEqual(await reply, { text: 'Click acknowledged by the server: Hello there' });
});

test('answers commands per client with structured responses', async (t) => {
  const { url } = await startServer(t);
  const { socket: first } = await openClient(t, url);
  const { socket: second } = await openClient(t, url);

  let reply = waitFor(first, 'command_response');
  first.emit('onCommand', 'help');
  const help = await reply;
  assert.equal(help.type, 'list');
  assert.equal(help.ordered, false);
  assert.ok(help.items.length >= 4);

  reply = waitFor(first, 'command_response');
  first.emit('onCommand', 'ping');
  assert.deepEqual(await reply, { type: 'text', text: 'pong' });

  reply = waitFor(first, 'command_response');
  first.emit('onCommand', 'history');
  assert.deepEqual(
    (await reply).items.map((item) => item.text),
    ['ping', 'help'],
  );

  reply = waitFor(second, 'command_response');
  second.emit('onCommand', 'history');
  assert.match((await reply).text, /No command history yet/);

  reply = waitFor(first, 'command_response');
  first.emit('onCommand', 'history -c');
  assert.deepEqual(await reply, { type: 'text', text: 'History cleared' });
});

test('broadcasts chat messages as plain data with length limits', async (t) => {
  const { url } = await startServer(t);
  const { socket: first } = await openClient(t, url);
  const { socket: second } = await openClient(t, url);

  const firstReceives = waitFor(first, 'chat:message');
  const secondReceives = waitFor(second, 'chat:message');

  first.emit('chat:message', {
    clientId: 'client-a',
    author: '<img src=x onerror=alert(1)>',
    text: '<script>alert("xss")</script> hello',
  });

  const [a, b] = await Promise.all([firstReceives, secondReceives]);
  assert.equal(a.id, b.id);
  assert.equal(a.clientId, 'client-a');
  assert.equal(a.author, '<img src=x onerror=alert(1)>');
  assert.equal(a.text, '<script>alert("xss")</script> hello');
  assert.ok(!Number.isNaN(Date.parse(a.sentAt)));
  assert.deepEqual(Object.keys(a).sort(), ['author', 'clientId', 'id', 'sentAt', 'text']);

  const longMessage = waitFor(second, 'chat:message');
  first.emit('chat:message', { clientId: 'client-a', author: '', text: 'y'.repeat(900) });
  const truncated = await longMessage;
  assert.equal(truncated.author, 'Guest');
  assert.equal(truncated.text.length, 500);
  assert.ok(truncated.text.endsWith('…'));
});

test('ignores empty chat messages and rate limits floods', async (t) => {
  const { url } = await startServer(t);
  const { socket } = await openClient(t, url);

  const received = [];
  socket.on('chat:message', (payload) => received.push(payload));

  socket.emit('chat:message', { clientId: 'c', author: 'Alex Morgan', text: '   ' });
  for (let index = 0; index < 16; index += 1) {
    socket.emit('chat:message', { clientId: 'c', author: 'Alex Morgan', text: `msg ${index}` });
  }
  const warning = await waitFor(socket, 'message');
  assert.match(warning.text, /Too many messages/);
  assert.equal(received.length, 15);
});

test('blocks cross-origin requests by default and allows configured origins only', async (t) => {
  const locked = await startServer(t);
  const lockedResponse = await httpGet(`${locked.url}/socket.io/?EIO=4&transport=polling`, {
    Origin: 'https://evil.example',
  });
  assert.equal(lockedResponse.headers.get('access-control-allow-origin'), null);

  const open = await startServer(t, { corsOrigin: 'https://app.example.com, https://preview.example.com' });
  const allowed = await httpGet(`${open.url}/socket.io/?EIO=4&transport=polling`, {
    Origin: 'https://app.example.com',
  });
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://app.example.com');

  const denied = await httpGet(`${open.url}/socket.io/?EIO=4&transport=polling`, {
    Origin: 'https://evil.example',
  });
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
});

test('browser client never renders HTML strings', async () => {
  const source = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
  for (const token of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(']) {
    assert.ok(!source.includes(token), `public/app.js should not use ${token}`);
  }
});
