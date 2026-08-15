import React, { useState, useEffect, useRef } from 'react';
import './Chat.css';

export default function Chat({ socket, roomId, userId, username }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [typingUsers, setTypingUsers] = useState([]);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    if (!socket) return;

    const handleMessage = (msg) => {
      setMessages(prev => [...prev, msg]);
    };

    const handleTyping = ({ userId: tUserId, username: tUsername, isTyping }) => {
      if (tUserId === userId) return;
      setTypingUsers(prev => {
        if (isTyping) {
          if (!prev.find(u => u.userId === tUserId)) {
            return [...prev, { userId: tUserId, username: tUsername }];
          }
          return prev;
        } else {
          return prev.filter(u => u.userId !== tUserId);
        }
      });
    };

    socket.on('chat-message', handleMessage);
    socket.on('typing', handleTyping);

    return () => {
      socket.off('chat-message', handleMessage);
      socket.off('typing', handleTyping);
    };
  }, [socket, userId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleInputChange = (e) => {
    setInput(e.target.value);
    
    if (socket) {
      socket.emit('typing', { roomId, isTyping: true });
      
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('typing', { roomId, isTyping: false });
      }, 1500);
    }
  };

  const sendMessage = (e) => {
    e?.preventDefault();
    const txt = input.trim();
    if (!txt || !socket) return;
    
    const msg = {
      id: Date.now().toString(),
      userId,
      username,
      text: txt,
      timestamp: new Date().toISOString()
    };
    
    // Optimistic update
    setMessages(prev => [...prev, msg]);
    socket.emit('chat-message', { roomId, message: txt });
    
    setInput('');
    socket.emit('typing', { roomId, isTyping: false });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const formatTime = (ts) => {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="chat-container">
      <div className="chat-messages">
        {messages.map((msg, idx) => {
          const isOwn = msg.userId === userId;
          return (
            <div key={msg.id || idx} className={`chat-message ${isOwn ? 'own' : 'other'}`}>
              {!isOwn && <span className="chat-username">{msg.username}</span>}
              <div className="chat-bubble">
                <span className="chat-text">{msg.text}</span>
                <span className="chat-time">{formatTime(msg.timestamp)}</span>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      <div className="chat-typing-indicator">
        {typingUsers.length > 0 && (
          <span>
            {typingUsers.map(u => u.username).join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing...
          </span>
        )}
      </div>

      <div className="chat-input-area">
        <textarea 
          className="input chat-textarea" 
          value={input}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder="Type a message..."
          rows={2}
        />
        <button className="btn btn-primary" onClick={sendMessage}>Send</button>
      </div>
    </div>
  );
}
