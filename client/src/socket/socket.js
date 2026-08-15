import { io } from 'socket.io-client';

let socket = null;

export function getSocket() {
  return socket;
}

export function initSocket(token) {
  if (socket) socket.disconnect();
  socket = io('http://localhost:5000', {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
  });
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
