import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { api } from '../services/api';
import Members from '../components/Members';
import Chat from '../components/Chat';
import VoiceChat from '../components/VoiceChat';
import './Room.css';

export default function Room() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const socket = useSocket();

  const [room, setRoom] = useState(null);
  const [code, setCode] = useState('');
  const [language, setLanguage] = useState('cpp');
  const [lock, setLock] = useState(null);
  const [members, setMembers] = useState([]);
  const [stdin, setStdin] = useState('');
  const [output, setOutput] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  
  const editorRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    
    const loadRoom = async () => {
      try {
        const data = await api.rooms.get(roomId);
        if (mounted) {
          setRoom(data.room);
          setCode(data.room?.code || '');
          setLanguage(data.room?.language || 'cpp');
          setLock(data.room?.lock || null);
          const initialMembers = (data.room?.participants || []).map(p => ({
            userId: p._id || p.id || p,
            username: p.username || 'User'
          }));
          setMembers(initialMembers);
          setIsLoading(false);
        }
      } catch (err) {
        console.error('Failed to load room:', err);
        navigate('/');
      }
    };
    
    loadRoom();
    return () => { mounted = false; };
  }, [roomId, navigate]);

  useEffect(() => {
    if (!socket || isLoading) return;

    socket.emit('join-room', roomId);

    const handleRoomUpdate = (data) => {
      setCode(data.code || '');
      setLanguage(data.language || 'cpp');
      setLock(data.lock);
      if (data.members) setMembers(data.members);
    };

    const handleEditorChange = ({ code: newCode }) => {
      setCode(newCode);
    };

    const handleLanguageChange = ({ language: newLang }) => {
      setLanguage(newLang);
    };

    const handleLockUpdate = ({ lock: newLock }) => {
      setLock(newLock);
    };

    const handleMembersUpdate = (data) => {
      const list = data.members || data.participants || [];
      setMembers(list);
    };

    const handleUserJoined = (newUser) => {
      const uId = newUser.userId || newUser._id || newUser.id;
      if (!uId) return;
      setMembers(prev => {
        const safePrev = Array.isArray(prev) ? prev : [];
        if (safePrev.find(u => (u.userId || u._id || u.id) === uId)) return safePrev;
        return [...safePrev, { userId: uId, username: newUser.username || 'User' }];
      });
    };

    const handleUserLeft = ({ userId: leftUserId }) => {
      setMembers(prev => {
        const safePrev = Array.isArray(prev) ? prev : [];
        return safePrev.filter(u => (u.userId || u._id || u.id) !== leftUserId);
      });
    };

    socket.on('room-update', handleRoomUpdate);
    socket.on('editor-change', handleEditorChange);
    socket.on('language-change', handleLanguageChange);
    socket.on('lock-update', handleLockUpdate);
    socket.on('members-update', handleMembersUpdate);
    socket.on('user-joined', handleUserJoined);
    socket.on('user-left', handleUserLeft);

    return () => {
      socket.off('room-update', handleRoomUpdate);
      socket.off('editor-change', handleEditorChange);
      socket.off('language-change', handleLanguageChange);
      socket.off('lock-update', handleLockUpdate);
      socket.off('members-update', handleMembersUpdate);
      socket.off('user-joined', handleUserJoined);
      socket.off('user-left', handleUserLeft);
      socket.emit('leave-room', roomId);
    };
  }, [socket, roomId, isLoading]);

  const handleEditorMount = (editor) => {
    editorRef.current = editor;
  };

  const handleCodeChange = (value) => {
    setCode(value);
    const currentUserId = user?.id || user?._id;
    if (lock && lock.userId === currentUserId) {
      socket.emit('editor-change', { roomId, code: value });
    }
  };

  const handleLanguageChange = (e) => {
    const newLang = e.target.value;
    setLanguage(newLang);
    if (socket) {
      socket.emit('language-change', { roomId, language: newLang });
    }
  };

  const acquireLock = () => {
    if (socket) socket.emit('lock-acquire', { roomId });
  };

  const releaseLock = () => {
    if (socket) socket.emit('lock-release', { roomId });
  };

  const handleRunCode = async () => {
    setIsRunning(true);
    setOutput(null);
    try {
      const result = await api.execute.run({ language, code, stdin });
      setOutput(result);
    } catch (err) {
      setOutput({ error: err.message });
    } finally {
      setIsRunning(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (socket) socket.emit('leave-room', roomId);
    try {
      await api.rooms.leave(roomId);
    } catch (e) {
      console.error(e);
    }
    navigate('/');
  };

  if (isLoading || !room || !user) {
    return <div className="spinner" style={{margin: '20vh auto', display: 'block'}} />;
  }

  const currentUserId = user.id || user._id;
  const isReadOnly = lock !== null && lock.userId !== currentUserId;

  return (
    <div className="room-container">
      <div className="room-header">
        <div className="room-title">
          <h2>{room?.name || 'Room'}</h2>
          <span className="badge">ID: {roomId}</span>
        </div>
        
        <div className="room-actions">
          <select className="input room-select" value={language} onChange={handleLanguageChange}>
            <option value="cpp">C++</option>
            <option value="java">Java</option>
            <option value="python">Python</option>
          </select>
          <button className="btn btn-danger btn-sm" onClick={handleLeaveRoom}>Leave</button>
        </div>
      </div>

      <div className="room-layout">
        <div className="room-left">
          <div className={`lock-banner ${lock ? (lock.userId === currentUserId ? 'lock-own' : 'lock-other') : 'lock-free'}`}>
            {lock && lock.userId !== currentUserId && (
              <span>⚠️ Editor locked by {lock.username}</span>
            )}
            {lock && lock.userId === currentUserId && (
              <>
                <span>✅ You own the lock</span>
                <button className="btn btn-sm btn-secondary" onClick={releaseLock}>Release</button>
              </>
            )}
            {!lock && (
              <>
                <span>✉️ Editor is free</span>
                <button className="btn btn-sm btn-primary" onClick={acquireLock}>Acquire Lock</button>
              </>
            )}
          </div>

          <div className="editor-wrapper">
            <Editor
              height="100%"
              language={language}
              theme="vs-dark"
              value={code}
              onChange={handleCodeChange}
              onMount={handleEditorMount}
              options={{
                readOnly: isReadOnly,
                minimap: { enabled: false },
                fontSize: 14,
                wordWrap: 'on'
              }}
            />
          </div>

          <div className="execution-panel">
            <div className="execution-inputs">
              <div className="stdin-area">
                <label className="form-label">Standard Input (stdin)</label>
                <textarea 
                  className="input stdin-textarea" 
                  value={stdin} 
                  onChange={e => setStdin(e.target.value)} 
                  placeholder="Input for your program..."
                />
              </div>
              <div className="run-action">
                <button 
                  className="btn btn-primary run-btn" 
                  onClick={handleRunCode} 
                  disabled={isRunning}
                >
                  {isRunning ? <span className="spinner"></span> : 'Run Code'}
                </button>
              </div>
            </div>

            <div className="output-area">
              <label className="form-label">Output</label>
              <div className="output-box">
                {output ? (
                  <>
                    {output.error && <div className="text-error">{output.error}</div>}
                    {output.stdout && <pre className="text-success">{output.stdout}</pre>}
                    {output.stderr && <pre className="text-error">{output.stderr}</pre>}
                    {output.exitCode !== undefined && (
                      <div className="output-meta">
                        Exit Code: {output.exitCode} | Time: {output.executionTime}ms
                      </div>
                    )}
                  </>
                ) : (
                  <span className="text-muted">No output yet. Run the code to see results.</span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="room-right">
          <VoiceChat 
            socket={socket} 
            roomId={roomId} 
            userId={currentUserId} 
            members={members} 
          />
          <Members 
            members={members} 
            currentUserId={currentUserId} 
          />
          <div className="chat-wrapper">
            <Chat 
              socket={socket} 
              roomId={roomId} 
              userId={currentUserId} 
              username={user.username} 
            />
          </div>
        </div>
      </div>
    </div>
  );
}
