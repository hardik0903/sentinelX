// server/src/socket.js
import { Server } from 'socket.io';

let ioInstance = null;

export function createSocket(server, corsOrigin = '*') {
  if (ioInstance) return ioInstance;
  const io = new Server(server, { cors: { origin: corsOrigin, methods: ['GET', 'POST'] } });

  io.on('connection', socket => {
    console.log('Socket connected', socket.id);
    socket.on('disconnect', () => { console.log('Socket disconnected', socket.id); });
  });

  ioInstance = io;
  return ioInstance;
}

export function emitNewPost(io, rawApiPayload, normalized) {
  if (!io) return;
  // emit raw and normalized channels
  io.emit('new_flagged_post', rawApiPayload);
  io.emit('new_flagged_post_normalized', normalized);
}
