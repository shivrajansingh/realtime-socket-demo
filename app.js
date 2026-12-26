import { createRealtimeServer } from './server/index.js';
import { loadEnvFile } from './server/load-env.js';

loadEnvFile();

const rawPort = process.env.PORT ?? '3000';
const port = Number.parseInt(rawPort, 10);

if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error(`Invalid PORT "${rawPort}". Use an integer between 0 and 65535.`);
  process.exit(1);
}

const { httpServer } = createRealtimeServer();

httpServer.listen(port, () => {
  const address = httpServer.address();
  const actualPort = address && typeof address === 'object' ? address.port : port;
  console.log(`Realtime Socket Demo server listening on http://localhost:${actualPort}`);
  console.log('Open the URL in two browser tabs to see live broadcasts. Append ?demo=1 for standalone demo mode.');
});

let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}, shutting down.`);
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
