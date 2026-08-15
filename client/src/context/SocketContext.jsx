import React, { createContext, useContext, useEffect, useState } from 'react';
import { initSocket, disconnectSocket } from '../socket/socket';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (user && token) {
      const s = initSocket(token);
      setSocket(s);
      s.on('connect', () => console.log('Socket connected:', s.id));
      s.on('disconnect', () => console.log('Socket disconnected'));
      s.on('connect_error', (err) => console.error('Socket error:', err.message));
      return () => {
        disconnectSocket();
        setSocket(null);
      };
    }
  }, [user]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}
