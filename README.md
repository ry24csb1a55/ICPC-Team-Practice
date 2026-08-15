# 🏆 ICPC Team Practice Platform

> A real-time collaborative coding environment for competitive programming teams. Simulates the ICPC one-PC constraint — three people, one shared editor, one voice channel.

---

## 📸 Features

- **🔐 Authentication** — Register, login, JWT-based sessions
- **🏠 Room Management** — Create/join rooms with a 6-character Room ID (max 3 members)
- **📝 Collaborative Code Editor** — Monaco Editor with real-time sync via Socket.IO
- **🔒 Typing Lock** — Only one person can edit at a time. Lock auto-expires after 30s of inactivity
- **💬 Team Chat** — Real-time chat with typing indicators and timestamps
- **🎤 Voice Chat** — Peer-to-peer audio via WebRTC (no server relay needed)
- **▶️ Code Runner** — Execute C++, Java, and Python with stdin support and timeout protection
- **👥 Member Presence** — See who's online in the room in real-time

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, Monaco Editor, Socket.IO Client, WebRTC |
| Backend | Node.js, Express.js, Socket.IO |
| Database | MongoDB (Mongoose) |
| Cache / State | Redis (ioredis) |
| Auth | JWT (jsonwebtoken), bcryptjs |
| Code Execution | Node.js child_process (g++, javac, python3) |
| Styling | Plain CSS (no framework) |

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    CLIENT (React / Vite)                 │
│                                                         │
│  Pages: Login · Register · Dashboard · Room             │
│  Components: Editor · Chat · VoiceChat · Members        │
│  Hooks: useWebRTC                                        │
│  Context: AuthContext · SocketContext                    │
└──────────────────────┬──────────────────────────────────┘
                       │ HTTP + WebSocket
┌──────────────────────▼──────────────────────────────────┐
│                    SERVER (Express + Socket.IO)          │
│                                                         │
│  REST API:  /api/auth  /api/rooms  /api/execute         │
│  Socket:    join-room · editor-change · lock-acquire    │
│             chat-message · voice-signal · ...           │
└──────────┬────────────────────────┬────────────────────-┘
           │                        │
  ┌────────▼───────┐      ┌─────────▼──────────┐
  │   MongoDB      │      │    Redis            │
  │  Users, Rooms  │      │  Lock, Code, Lang,  │
  │  (persistent)  │      │  Members (volatile) │
  └────────────────┘      └────────────────────-┘
```

### Socket.IO Events

| Event | Direction | Description |
|---|---|---|
| `join-room` | Client → Server | Join a room's socket channel |
| `leave-room` | Client → Server | Leave the room channel |
| `editor-change` | Client → Server | Broadcast code change (lock holder only) |
| `cursor-change` | Client → Server | Broadcast cursor position |
| `language-change` | Client → Server | Change code language |
| `lock-acquire` | Client → Server | Request editor lock |
| `lock-release` | Client → Server | Release editor lock |
| `chat-message` | Client → Server | Send a chat message |
| `typing` | Client → Server | Typing indicator in chat |
| `voice-signal` | Client → Server | WebRTC signaling (offer/answer/ICE) |
| `room-update` | Server → Client | Full room state on join |
| `members-update` | Server → Client | Updated members list |
| `lock-update` | Server → Client | Lock state changed |
| `user-joined` | Server → Client | A user joined the room |
| `user-left` | Server → Client | A user left the room |
| `disconnect` | System | Auto-cleanup on disconnection |

---

## 🚀 How to Run

### Prerequisites

Make sure these are installed and running:

- **Node.js** v18+
- **MongoDB** (running on `localhost:27017`)
- **Redis** (running on `localhost:6379`)
- **g++** (for C++ execution)
- **javac** / **java** (for Java execution)
- **python3** (for Python execution)

### 1. Clone and Install

```bash
# Install server dependencies
cd server
npm install

# Install client dependencies
cd ../client
npm install
```

### 2. Configure Environment

The server reads from `server/.env` (already set up with defaults):

```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/icpc-platform
REDIS_URL=redis://localhost:6379
JWT_SECRET=your_super_secret_jwt_key_change_in_production
```

### 3. Start MongoDB and Redis

```bash
# MongoDB (Linux/Mac)
mongod

# Redis (Linux/Mac)
redis-server

# Windows: start both services from their installers
```

### 4. Run the App

```bash
# Terminal 1: Start backend
cd server
npm start          # or: npm run dev (uses nodemon)

# Terminal 2: Start frontend
cd client
npm run dev

# App is now at http://localhost:3000
```

---

## 📁 Project Structure

```
icpc-team-practice-platform/
│
├── server/                     # Express + Socket.IO backend
│   ├── index.js                # Entry point
│   ├── .env                    # Environment variables
│   ├── routes/
│   │   ├── auth.js             # Auth routes
│   │   ├── rooms.js            # Room management routes
│   │   └── execute.js          # Code execution route
│   ├── controllers/
│   │   ├── authController.js   # Register, login, getMe
│   │   ├── roomController.js   # CRUD for rooms
│   │   └── executeController.js# Run code via child_process
│   ├── models/
│   │   ├── User.js             # Mongoose User schema
│   │   └── Room.js             # Mongoose Room schema
│   ├── socket/
│   │   └── socketHandler.js    # All Socket.IO event logic
│   ├── services/
│   │   ├── redisService.js     # Redis lock + room state ops
│   │   └── executionService.js # child_process execution pipeline
│   ├── middleware/
│   │   └── auth.js             # JWT verification middleware
│   └── utils/
│       └── helpers.js          # generateRoomId, asyncHandler
│
├── client/                     # React + Vite frontend
│   ├── index.html
│   ├── vite.config.js
│   ├── src/
│   │   ├── main.jsx            # React entry point
│   │   ├── App.jsx             # Router + context providers
│   │   ├── index.css           # Global dark theme CSS
│   │   ├── context/
│   │   │   ├── AuthContext.jsx # Auth state (user, login, logout)
│   │   │   └── SocketContext.jsx # Socket.IO instance
│   │   ├── socket/
│   │   │   └── socket.js       # Socket singleton (init/get/disconnect)
│   │   ├── services/
│   │   │   └── api.js          # HTTP API client (fetch wrapper)
│   │   ├── hooks/
│   │   │   └── useWebRTC.js    # WebRTC P2P voice hook
│   │   ├── pages/
│   │   │   ├── Login.jsx       # Login page
│   │   │   ├── Register.jsx    # Register page
│   │   │   ├── Dashboard.jsx   # Create/join rooms
│   │   │   └── Room.jsx        # Main collaborative room
│   │   └── components/
│   │       ├── Navbar.jsx      # Top navigation
│   │       ├── Members.jsx     # Online members list
│   │       ├── Chat.jsx        # Real-time chat panel
│   │       └── VoiceChat.jsx   # WebRTC voice panel
│
└── README.md
```

---

## 🔮 Future Improvements

- Problem tracker integration (fetch from Codeforces API)
- Session history — save code snapshots after each run
- Persistent chat log in MongoDB
- Multiple code files / tabs support
- Difficulty rating tags for practice sessions
- Team stats dashboard (problems solved, session time)
- Mobile-responsive layout
- TURN server for WebRTC in restrictive networks

---

## 📄 License

MIT — free to use for learning and portfolio purposes.
