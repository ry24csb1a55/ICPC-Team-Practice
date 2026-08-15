const Redis = require('ioredis');

// Create Redis client with graceful error handling
const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
  lazyConnect: true,
  enableOfflineQueue: false,
  retryStrategy: (times) => {
    if (times > 3) return null; // stop retrying
    return Math.min(times * 200, 1000);
  }
});

let redisAvailable = false;

redis.on('connect', () => {
  redisAvailable = true;
  console.log('✅ Redis connected');
});

redis.on('error', (err) => {
  if (redisAvailable) {
    console.warn('⚠️  Redis disconnected:', err.message);
  } else {
    console.warn('⚠️  Redis not available — lock/sync features disabled. Start Redis to enable them.');
  }
  redisAvailable = false;
});

// Try to connect
redis.connect().catch(() => {});

// Safe wrapper — returns fallback if Redis is down
async function safeRedis(fn, fallback = null) {
  if (!redisAvailable) return fallback;
  try {
    return await fn();
  } catch (err) {
    console.warn('Redis op failed:', err.message);
    return fallback;
  }
}

async function acquireLock(roomId, userId, username) {
  return await safeRedis(async () => {
    const key = `room:${roomId}:lock`;
    const val = JSON.stringify({ userId, username, acquiredAt: Date.now() });
    const result = await redis.set(key, val, 'EX', 30, 'NX');
    if (result === 'OK') {
      return { success: true };
    } else {
      const existingLockStr = await redis.get(key);
      const existingLock = existingLockStr ? JSON.parse(existingLockStr) : null;
      return { success: false, lock: existingLock };
    }
  }, { success: true }); // fallback: grant lock freely if Redis is down
}

async function releaseLock(roomId, userId) {
  await safeRedis(async () => {
    const key = `room:${roomId}:lock`;
    const existingLockStr = await redis.get(key);
    if (existingLockStr) {
      const existingLock = JSON.parse(existingLockStr);
      if (existingLock.userId === userId) {
        await redis.del(key);
      }
    }
  });
}

async function getLock(roomId) {
  return await safeRedis(async () => {
    const key = `room:${roomId}:lock`;
    const lockStr = await redis.get(key);
    return lockStr ? JSON.parse(lockStr) : null;
  }, null);
}

async function refreshLock(roomId, userId) {
  await safeRedis(async () => {
    const key = `room:${roomId}:lock`;
    const lockStr = await redis.get(key);
    if (lockStr) {
      const lock = JSON.parse(lockStr);
      if (lock.userId === userId) {
        await redis.expire(key, 30);
      }
    }
  });
}

async function setRoomCode(roomId, code) {
  await safeRedis(() => redis.set(`room:${roomId}:code`, code));
}

async function getRoomCode(roomId) {
  return await safeRedis(() => redis.get(`room:${roomId}:code`), null);
}

async function setRoomLanguage(roomId, language) {
  await safeRedis(() => redis.set(`room:${roomId}:language`, language));
}

async function getRoomLanguage(roomId) {
  return await safeRedis(() => redis.get(`room:${roomId}:language`), null);
}

async function addRoomMember(roomId, userId, username) {
  await safeRedis(() => redis.hset(`room:${roomId}:members`, userId, username));
}

async function removeRoomMember(roomId, userId) {
  await safeRedis(() => redis.hdel(`room:${roomId}:members`, userId));
}

async function getRoomMembers(roomId) {
  return await safeRedis(async () => {
    const membersHash = await redis.hgetall(`room:${roomId}:members`);
    if (!membersHash) return [];
    return Object.keys(membersHash).map(userId => ({
      userId,
      username: membersHash[userId]
    }));
  }, []);
}

async function clearRoomState(roomId) {
  await safeRedis(async () => {
    const keys = await redis.keys(`room:${roomId}:*`);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  });
}

module.exports = {
  acquireLock,
  releaseLock,
  getLock,
  refreshLock,
  setRoomCode,
  getRoomCode,
  setRoomLanguage,
  getRoomLanguage,
  addRoomMember,
  removeRoomMember,
  getRoomMembers,
  clearRoomState,
  isRedisAvailable: () => redisAvailable
};
