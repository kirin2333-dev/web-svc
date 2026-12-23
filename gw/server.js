// Authenticated HTTP CONNECT proxy, single-file zero-dependency Node.
// Env: PORT (default 8080), GW_USER, GW_PASS (required).
// Only CONNECT to port 443. Plain HTTP requests get 405 (health: GET /healthz).
const http = require('http');
const net = require('net');
const crypto = require('crypto');

const PORT = parseInt(process.env.PORT || '8080', 10);
const USER = process.env.GW_USER || '';
const PASS = process.env.GW_PASS || '';
if (!USER || !PASS) { console.error('GW_USER/GW_PASS required'); process.exit(1); }
const EXPECTED = 'Basic ' + Buffer.from(USER + ':' + PASS).toString('base64');

function authorized(req) {
  const got = req.headers['proxy-authorization'] || '';
  const a = Buffer.from(got), b = Buffer.from(EXPECTED);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const server = http.createServer((req, res) => {
  if (req.url === '/healthz') { res.writeHead(200); res.end('ok'); return; }
  res.writeHead(405); res.end();
});

server.on('connect', (req, clientSocket, head) => {
  if (!authorized(req)) {
    clientSocket.write('HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm="gw"\r\n\r\n');
    clientSocket.destroy();
    return;
  }
  const [host, portStr] = (req.url || '').split(':');
  const port = parseInt(portStr || '443', 10);
  if (!host || port !== 443) {
    clientSocket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    clientSocket.destroy();
    return;
  }
  const upstream = net.connect(port, host, () => {
    clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head && head.length) upstream.write(head);
    upstream.pipe(clientSocket);
    clientSocket.pipe(upstream);
  });
  upstream.on('error', () => { clientSocket.destroy(); });
  clientSocket.on('error', () => { upstream.destroy(); });
  clientSocket.setTimeout(120000, () => { clientSocket.destroy(); upstream.destroy(); });
});

server.listen(PORT, () => console.log('gw listening', PORT));
