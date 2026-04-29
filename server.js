const http = require('http');
const WebSocket = require('ws');

const PORT = process.env.PORT || 8080;
const rooms = new Map();

const server = http.createServer((req, res) => {
  res.writeHead(200);
  res.end('CubeWarzzz relay');
});

const wss = new WebSocket.Server({ server });

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

wss.on('connection', ws => {
  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.type === 'create') {
      let code;
      do { code = generateCode(); } while (rooms.has(code));
      rooms.set(code, { host: ws, guest: null });
      ws.roomCode = code;
      ws.role = 'host';
      ws.send(JSON.stringify({ type: 'created', code }));

    } else if (msg.type === 'join') {
      const code = msg.code?.toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        ws.send(JSON.stringify({ type: 'error', message: 'Room not found' }));
        return;
      }
      if (room.guest) {
        ws.send(JSON.stringify({ type: 'error', message: 'Room is full' }));
        return;
      }
      room.guest = ws;
      ws.roomCode = code;
      ws.role = 'guest';
      ws.send(JSON.stringify({ type: 'start', myPlayer: 2 }));
      room.host.send(JSON.stringify({ type: 'start', myPlayer: 1 }));

    } else {
      const room = rooms.get(ws.roomCode);
      if (!room) return;
      const peer = ws.role === 'host' ? room.guest : room.host;
      if (peer?.readyState === WebSocket.OPEN) peer.send(raw.toString());
    }
  });

  ws.on('close', () => {
    if (!ws.roomCode) return;
    const room = rooms.get(ws.roomCode);
    if (!room) return;
    const peer = ws.role === 'host' ? room.guest : room.host;
    if (peer?.readyState === WebSocket.OPEN) {
      peer.send(JSON.stringify({ type: 'opponent_left' }));
    }
    rooms.delete(ws.roomCode);
  });
});

server.listen(PORT, () => console.log(`Listening on ${PORT}`));
