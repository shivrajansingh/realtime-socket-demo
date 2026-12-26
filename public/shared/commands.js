export const MAX_COMMAND_LENGTH = 120;
export const MAX_MESSAGE_LENGTH = 500;
export const MAX_AUTHOR_LENGTH = 32;
export const MAX_HISTORY_ITEMS = 50;

export const HELP_TOPICS = Object.freeze([
  Object.freeze({ key: 'help', description: 'List every command, or run "help <command>" for a single topic.' }),
  Object.freeze({ key: 'history', description: 'Show the commands you have run in this session.' }),
  Object.freeze({ key: 'history -c', description: 'Clear your saved command history.' }),
  Object.freeze({ key: 'ping', description: 'Check that the command channel is responsive.' }),
  Object.freeze({ key: 'clear', description: 'Clear the chat feed in this browser tab.' }),
]);

export function normalizeText(value, maxLength = 0) {
  if (typeof value !== 'string') return '';
  const collapsed = value.replace(/\s+/g, ' ').trim();
  if (!maxLength || collapsed.length <= maxLength) return collapsed;
  return `${collapsed.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

export function createHistoryStore() {
  return new Map();
}

export function recordCommand(store, clientId, command, maxItems = MAX_HISTORY_ITEMS) {
  const key = String(clientId ?? '');
  const entries = store.get(key) ?? [];
  entries.push(command);
  if (entries.length > maxItems) entries.splice(0, entries.length - maxItems);
  store.set(key, entries);
}

export function getHistory(store, clientId) {
  const entries = store.get(String(clientId ?? '')) ?? [];
  return [...entries].reverse();
}

export function clearHistory(store, clientId) {
  store.delete(String(clientId ?? ''));
}

function textResponse(text) {
  return { type: 'text', text };
}

export function runCommand(store, clientId, rawCommand) {
  const command = normalizeText(rawCommand, MAX_COMMAND_LENGTH);
  if (!command) return textResponse('Type a command such as "help".');

  const lower = command.toLowerCase();

  if (lower === 'history -c') {
    clearHistory(store, clientId);
    return textResponse('History cleared');
  }

  if (lower === 'history') {
    const entries = getHistory(store, clientId);
    if (entries.length === 0) return textResponse('No command history yet. Run "help" to get started.');
    return {
      type: 'list',
      ordered: true,
      items: entries.map((entry) => ({ label: '', text: entry })),
    };
  }

  recordCommand(store, clientId, command);

  if (lower === 'help') {
    return {
      type: 'list',
      ordered: false,
      items: HELP_TOPICS.map((topic) => ({ label: topic.key, text: topic.description })),
    };
  }

  if (lower.startsWith('help ')) {
    const topic = lower.slice(5).trim();
    const match = HELP_TOPICS.find((entry) => entry.key === topic);
    return match
      ? textResponse(`${match.key}: ${match.description}`)
      : textResponse(`Unknown help topic "${topic}". Run "help" to list every topic.`);
  }

  if (lower === 'ping') return textResponse('pong');
  if (lower === 'clear') return { type: 'clear' };

  return textResponse(`"${command}" is not a command. Run "help" to see what is available.`);
}
