const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { 
  acquireLock, releaseLock, getLock, refreshLock,
  setRoomCode, getRoomCode, setRoomLanguage, getRoomLanguage,
  addRoomMember, removeRoomMember, getRoomMembers, clearRoomState
} = require('../services/redisService');
const Room = require('../models/Room');

const userSocketMap = new Map(); // userId -> socketId
const socketDataMap = new Map(); // socketId -> { userId, username, rooms: Set<roomId> }

function setupSocket(io) {
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error('Authentication error'));
    }
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
      socket.userId = decoded.id;
      socket.username = decoded.username;
      
      userSocketMap.set(socket.userId, socket.id);
      socketDataMap.set(socket.id, {
        userId: socket.userId,
        username: socket.username,
        rooms: new Set()
      });
      
      next();
    } catch (err) {
      return next(new Error('Authentication error'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('join-room', async (payload) => {
      try {
        const roomId = typeof payload === 'string' ? payload : payload?.roomId;
        if (!roomId) return socket.emit('error', { message: 'Invalid room ID' });

        const room = await Room.findOne({ roomId });
        if (!room) return socket.emit('error', { message: 'Room not found' });
        if (!room.isActive) return socket.emit('error', { message: 'Room is inactive' });
        
        if (!room.participants.map(p => p.toString()).includes(socket.userId)) {
          return socket.emit('error', { message: 'You are not a participant of this room' });
        }

        socket.join(roomId);
        
        const sd = socketDataMap.get(socket.id);
        if (sd) sd.rooms.add(roomId);

        await addRoomMember(roomId, socket.userId, socket.username);
        
        const code = await getRoomCode(roomId) || room.code;
        const language = await getRoomLanguage(roomId) || room.language;
        const lock = await getLock(roomId);
        const members = await getRoomMembers(roomId);

        socket.emit('room-update', { room, code, language, lock, members });
        
        socket.to(roomId).emit('user-joined', { userId: socket.userId, username: socket.username });
        io.to(roomId).emit('members-update', { members });
      } catch (err) {
        socket.emit('error', { message: err.message });
      }
    });

    socket.on('leave-room', async (payload) => {
      try {
        const roomId = typeof payload === 'string' ? payload : payload?.roomId;
        if (!roomId) return;

        socket.leave(roomId);
        
        const sd = socketDataMap.get(socket.id);
        if (sd) sd.rooms.delete(roomId);

        await removeRoomMember(roomId, socket.userId);
        
        const lock = await getLock(roomId);
        if (lock && lock.userId === socket.userId) {
          await releaseLock(roomId, socket.userId);
          io.to(roomId).emit('lock-update', { lock: null });
        }

        socket.to(roomId).emit('user-left', { userId: socket.userId, username: socket.username });
        const members = await getRoomMembers(roomId);
        io.to(roomId).emit('members-update', { members });
      } catch (err) {
        socket.emit('error', { message: err.message });
      }
    });

    socket.on('editor-change', async ({ roomId, code }) => {
      try {
        const lock = await getLock(roomId);
        if (!lock || lock.userId !== socket.userId) {
          return socket.emit('error', { message: 'You do not hold the editor lock' });
        }
        
        await refreshLock(roomId, socket.userId);
        await setRoomCode(roomId, code);
        
        socket.to(roomId).emit('editor-change', { code, userId: socket.userId });
      } catch (err) {
        socket.emit('error', { message: err.message });
      }
    });

    socket.on('cursor-change', ({ roomId, position }) => {
      socket.to(roomId).emit('cursor-change', { userId: socket.userId, username: socket.username, position });
    });

    socket.on('language-change', async ({ roomId, language }) => {
      try {
        await setRoomLanguage(roomId, language);
        await Room.findOneAndUpdate({ roomId }, { language });
        io.to(roomId).emit('language-change', { language, userId: socket.userId });
      } catch (err) {
        socket.emit('error', { message: err.message });
      }
    });

    socket.on('lock-acquire', async (payload) => {
      try {
        const roomId = typeof payload === 'string' ? payload : payload?.roomId;
        if (!roomId) return;
        const { success, lock } = await acquireLock(roomId, socket.userId, socket.username);
        if (success) {
          io.to(roomId).emit('lock-update', { lock: { userId: socket.userId, username: socket.username, acquiredAt: Date.now() } });
        } else {
          socket.emit('lock-denied', { currentOwner: lock.username, message: `Lock held by ${lock.username}` });
        }
      } catch (err) {
        socket.emit('error', { message: err.message });
      }
    });

    socket.on('lock-release', async (payload) => {
      try {
        const roomId = typeof payload === 'string' ? payload : payload?.roomId;
        if (!roomId) return;
        await releaseLock(roomId, socket.userId);
        io.to(roomId).emit('lock-update', { lock: null });
      } catch (err) {
        socket.emit('error', { message: err.message });
      }
    });

    socket.on('chat-message', ({ roomId, message }) => {
      io.to(roomId).emit('chat-message', {
        id: uuidv4(),
        userId: socket.userId,
        username: socket.username,
        message,
        timestamp: Date.now()
      });
    });

    socket.on('typing', ({ roomId, isTyping }) => {
      socket.to(roomId).emit('typing', { userId: socket.userId, username: socket.username, isTyping });
    });

    socket.on('voice-signal', ({ roomId, targetUserId, signal }) => {
      const targetSocketId = userSocketMap.get(targetUserId);
      if (targetSocketId) {
        io.to(targetSocketId).emit('voice-signal', {
          signal,
          fromUserId: socket.userId,
          fromUsername: socket.username
        });
      }
    });

    socket.on('disconnect', async () => {
      try {
        const sd = socketDataMap.get(socket.id);
        if (sd) {
          for (const roomId of sd.rooms) {
            await removeRoomMember(roomId, sd.userId);
            
            const lock = await getLock(roomId);
            if (lock && lock.userId === sd.userId) {
              await releaseLock(roomId, sd.userId);
              io.to(roomId).emit('lock-update', { lock: null });
            }
            
            socket.to(roomId).emit('user-left', { userId: sd.userId, username: sd.username });
            const members = await getRoomMembers(roomId);
            io.to(roomId).emit('members-update', { members });
          }
          userSocketMap.delete(sd.userId);
          socketDataMap.delete(socket.id);
        }
      } catch (err) {
        console.error('Disconnect error:', err);
      }
    });
  });
}

module.exports = {
  setupSocket
};
