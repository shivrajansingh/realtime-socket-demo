import { MAX_AUTHOR_LENGTH, MAX_MESSAGE_LENGTH, normalizeText } from './commands.js';

export const DEMO_BOT_NAME = 'Jordan Lee';

export const DEMO_MESSAGES = Object.freeze([
  Object.freeze({ author: 'Alex Morgan', text: 'Hey Jordan, is this chat connected to a Socket.IO server?' }),
  Object.freeze({
    author: 'Jordan Lee',
    text: 'Not right now. This is the standalone demo, so every reply is simulated in your browser.',
  }),
  Object.freeze({
    author: 'Alex Morgan',
    text: 'Got it. I can still send a message, run "help" in the command console, or ping the demo server.',
  }),
]);

export function buildDemoReply(author, text) {
  const name = normalizeText(author, MAX_AUTHOR_LENGTH) || 'there';
  const message = normalizeText(text, MAX_MESSAGE_LENGTH);
  const lower = message.toLowerCase();

  if (/^(hi|hello|hey|howdy|yo)\b/.test(lower)) {
    return `Hey ${name}! This is a simulated reply from the browser demo. Start the bundled Socket.IO server for real broadcasts.`;
  }

  if (/\b(help|how do i|how to)\b/.test(lower)) {
    return 'Everything stays in this tab for now. Run "help" in the command console, or start the Node.js server to chat between real clients.';
  }

  const quoted = message.length > 240 ? `${message.slice(0, 239).trimEnd()}…` : message;
  return `Demo echo: "${quoted}" — start the bundled Socket.IO server to broadcast messages between real clients.`;
}
