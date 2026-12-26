import {
  MAX_AUTHOR_LENGTH,
  MAX_COMMAND_LENGTH,
  MAX_MESSAGE_LENGTH,
  createHistoryStore,
  normalizeText,
  runCommand,
} from './shared/commands.js';
import { DEMO_BOT_NAME, DEMO_MESSAGES, buildDemoReply } from './shared/demo.js';

const config = Object.assign(
  { socketUrl: '', live: false },
  window.__REALTIME_SOCKET_DEMO_CONFIG__ || {},
);

const params = new URLSearchParams(window.location.search);
const SCRIPT_LOAD_TIMEOUT_MS = 8000;
const MAX_FEED_ITEMS = 200;

const els = {
  status: document.getElementById('status'),
  statusText: document.getElementById('status-text'),
  note: document.getElementById('chat-mode-note'),
  feed: document.getElementById('feed'),
  chatForm: document.getElementById('chat-form'),
  nameInput: document.getElementById('name-input'),
  messageInput: document.getElementById('message-input'),
  commandForm: document.getElementById('command-form'),
  commandInput: document.getElementById('command-input'),
  chips: document.getElementById('command-chips'),
  pingButton: document.getElementById('ping-button'),
};

const state = {
  mode: 'demo',
  clientId: createId(),
  transport: null,
  socket: null,
};

function createId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `client-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatTime(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function setStatus(stateName, text) {
  els.status.dataset.state = stateName;
  els.statusText.textContent = text;
}

function appendToFeed(node) {
  els.feed.append(node);
  while (els.feed.children.length > MAX_FEED_ITEMS) {
    els.feed.firstElementChild.remove();
  }
  els.feed.scrollTop = els.feed.scrollHeight;
}

function addSystemMessage(text, tone = 'info') {
  const item = document.createElement('li');
  item.className = `system tone-${tone}`;
  const paragraph = document.createElement('p');
  paragraph.textContent = String(text);
  item.append(paragraph);
  appendToFeed(item);
}

function addChatMessage(payload, options = {}) {
  const own = options.own ?? payload.clientId === state.clientId;
  const animate = options.animate ?? true;

  const item = document.createElement('li');
  item.className = `msg${own ? ' own' : ''}${animate ? '' : ' no-animation'}`;

  const meta = document.createElement('div');
  meta.className = 'msg-meta';

  const author = document.createElement('span');
  author.className = 'msg-author';
  author.textContent = String(payload.author || 'Guest');

  const time = document.createElement('time');
  time.className = 'msg-time';
  time.dateTime = payload.sentAt || new Date().toISOString();
  time.textContent = formatTime(time.dateTime);

  meta.append(author, time);

  const body = document.createElement('p');
  body.className = 'msg-text';
  body.textContent = String(payload.text || '');

  item.append(meta, body);
  appendToFeed(item);
}

function renderCommandResponse(response) {
  if (!response || typeof response !== 'object') return;

  if (response.type === 'clear') {
    els.feed.replaceChildren();
    addSystemMessage('Chat feed cleared.', 'info');
    return;
  }

  const item = document.createElement('li');
  item.className = 'system command-response';

  if (response.type === 'list' && Array.isArray(response.items)) {
    const list = document.createElement(response.ordered ? 'ol' : 'ul');
    for (const entry of response.items) {
      const row = document.createElement('li');
      const label = String(entry?.label ?? '');
      const text = String(entry?.text ?? '');
      if (label) {
        const strong = document.createElement('strong');
        strong.textContent = label;
        row.append(strong);
      }
      if (text) {
        const span = document.createElement('span');
        span.textContent = label ? ` — ${text}` : text;
        row.append(span);
      }
      list.append(row);
    }
    item.append(list);
  } else {
    const paragraph = document.createElement('p');
    paragraph.textContent = String(response.text || '');
    item.append(paragraph);
  }

  appendToFeed(item);
}

const handlers = {
  thetest(payload) {
    const description = typeof payload?.description === 'string' ? payload.description : 'Connected.';
    addSystemMessage(description, 'info');
  },
  message(payload) {
    const text = typeof payload === 'string' ? payload : payload?.text;
    if (typeof text === 'string' && text) addSystemMessage(text, 'event');
  },
  command_response(response) {
    renderCommandResponse(response);
  },
  'chat:message'(payload) {
    if (payload && typeof payload === 'object') addChatMessage(payload);
  },
};

function createDemoTransport() {
  const store = createHistoryStore();
  const timers = new Set();

  const later = (callback, delay) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      callback();
    }, delay);
    timers.add(timer);
  };

  return {
    mode: 'demo',
    emit(event, payload) {
      if (event === 'chat:message') {
        const text = normalizeText(payload?.text, MAX_MESSAGE_LENGTH);
        if (!text) return;
        later(() => {
          handlers['chat:message']({
            id: createId(),
            clientId: 'demo-bot',
            author: DEMO_BOT_NAME,
            text: buildDemoReply(payload?.author, text),
            sentAt: new Date().toISOString(),
          });
        }, 650);
      } else if (event === 'onCommand') {
        later(() => handlers.command_response(runCommand(store, 'demo-client', payload)), 100);
      } else if (event === 'onclick') {
        const title = normalizeText(payload?.title, 60);
        later(() => {
          handlers.message({
            text: title
              ? `Click acknowledged by the demo server: ${title}`
              : 'Click acknowledged by the demo server.',
          });
        }, 120);
      }
    },
    close() {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    },
  };
}

function startDemo(options = {}) {
  const { animate = true, notice = '' } = options;

  if (state.transport) state.transport.close();
  state.mode = 'demo';
  state.transport = createDemoTransport();
  state.socket = null;

  setStatus('demo', 'Demo mode · replies are simulated in your browser');
  els.note.textContent = 'Standalone demo · no server required';
  els.pingButton.textContent = 'Ping demo server';

  if (!els.nameInput.value.trim()) els.nameInput.value = 'Alex Morgan';
  if (notice) addSystemMessage(notice, 'warn');

  handlers.thetest({
    description: 'Hey there! You are in standalone demo mode. Replies are simulated in this browser tab.',
  });

  const now = Date.now();
  DEMO_MESSAGES.forEach((message, index) => {
    addChatMessage(
      {
        id: `demo-${index}`,
        clientId: message.author === 'Alex Morgan' ? state.clientId : 'demo-bot',
        author: message.author,
        text: message.text,
        sentAt: new Date(now - (DEMO_MESSAGES.length - index) * 45000).toISOString(),
      },
      { animate },
    );
  });

  if (!animate) {
    addSystemMessage(
      'Tip: run "help" in the command console, send a message for a simulated reply, or reload to retry the live server.',
      'info',
    );
  }
}

function loadSocketIoClient(baseUrl) {
  return new Promise((resolve, reject) => {
    if (typeof window.io === 'function') {
      resolve();
      return;
    }

    const script = document.createElement('script');
    const timer = setTimeout(() => {
      script.remove();
      reject(new Error('Timed out loading the Socket.IO client script.'));
    }, SCRIPT_LOAD_TIMEOUT_MS);

    script.src = `${baseUrl}/socket.io/socket.io.js`;
    script.async = true;
    script.onload = () => {
      clearTimeout(timer);
      if (typeof window.io === 'function') resolve();
      else reject(new Error('Socket.IO client script loaded without creating io().'));
    };
    script.onerror = () => {
      clearTimeout(timer);
      script.remove();
      reject(new Error('Could not load the Socket.IO client script.'));
    };

    document.head.append(script);
  });
}

function describeOrigin(baseUrl) {
  try {
    return new URL(baseUrl || window.location.origin).origin;
  } catch {
    return baseUrl || window.location.origin;
  }
}

async function startLive() {
  state.mode = 'live';
  state.transport = null;
  els.note.textContent = 'Live mode';
  els.pingButton.textContent = 'Ping server';
  setStatus('connecting', 'Connecting to the Socket.IO server…');

  const baseUrl = String(config.socketUrl || '')
    .trim()
    .replace(/\/+$/, '');

  try {
    await loadSocketIoClient(baseUrl);
  } catch (error) {
    startDemo({
      animate: false,
      notice: `${error.message} Switched to standalone demo mode.`,
    });
    return;
  }

  const socket = window.io(baseUrl || undefined, {
    timeout: SCRIPT_LOAD_TIMEOUT_MS,
    reconnection: false,
    withCredentials: false,
  });
  state.socket = socket;
  state.transport = {
    mode: 'live',
    emit: (event, payload) => socket.emit(event, payload),
    close: () => socket.close(),
  };

  let everConnected = false;

  socket.on('connect', () => {
    everConnected = true;
    setStatus('live', `Live · connected to ${describeOrigin(baseUrl)}`);
    els.note.textContent = 'Messages broadcast to every connected client';
    addSystemMessage('Live connection established.', 'info');
  });

  for (const eventName of ['thetest', 'message', 'command_response', 'chat:message']) {
    socket.on(eventName, (payload) => handlers[eventName](payload));
  }

  socket.on('connect_error', (error) => {
    if (everConnected) {
      setStatus('offline', 'Live connection lost · reload to reconnect');
      return;
    }
    startDemo({
      animate: false,
      notice: `Could not reach the Socket.IO server (${error?.message || 'connection error'}). Switched to standalone demo mode.`,
    });
  });

  socket.on('disconnect', (reason) => {
    if (reason === 'io client disconnect' || !everConnected) return;
    setStatus('offline', 'Live connection lost · reload to reconnect');
  });
}

els.chatForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!state.transport) return;

  const text = normalizeText(els.messageInput.value, MAX_MESSAGE_LENGTH);
  if (!text) return;
  const author = normalizeText(els.nameInput.value, MAX_AUTHOR_LENGTH);

  if (state.mode === 'demo') {
    addChatMessage(
      {
        id: createId(),
        clientId: state.clientId,
        author: author || 'Guest',
        text,
        sentAt: new Date().toISOString(),
      },
      { own: true },
    );
  }

  state.transport.emit('chat:message', { clientId: state.clientId, author, text });
  els.messageInput.value = '';
  els.messageInput.focus();
});

function submitCommand(rawCommand) {
  const command = normalizeText(rawCommand, MAX_COMMAND_LENGTH);
  if (!command) {
    addSystemMessage('Type a command such as "help".', 'info');
    return;
  }
  if (!state.transport) return;
  addSystemMessage(`› ${command}`, 'echo');
  state.transport.emit('onCommand', command);
}

els.commandForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submitCommand(els.commandInput.value);
  els.commandInput.value = '';
  els.commandInput.focus();
});

els.chips.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-command]');
  if (!button) return;
  submitCommand(button.dataset.command);
});

els.pingButton.addEventListener('click', () => {
  if (!state.transport) return;
  state.transport.emit('onclick', { title: 'Ping from the browser' });
});

if (config.live && params.get('demo') !== '1') {
  startLive();
} else {
  startDemo();
}
