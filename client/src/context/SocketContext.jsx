// client/src/context/SocketContext.jsx
import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';

const SocketContext = createContext(null);

// In development with Vite proxy, use localhost:5000 or relative path / custom server URL
const SERVER_URL = import.meta.env.VITE_SERVER_URL || (window.location.hostname === 'localhost' ? 'http://localhost:5000' : '/');

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('pulsechat_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [currentRoom, setCurrentRoom] = useState(() => {
    return localStorage.getItem('pulsechat_room') || null;
  });
  const [rooms, setRooms] = useState([]);
  const [messages, setMessages] = useState([]);
  const [roomUsers, setRoomUsers] = useState([]);
  const [typingUsers, setTypingUsers] = useState(new Set());
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [connectionError, setConnectionError] = useState(null);
  const [errorToast, setErrorToast] = useState(null);

  const socketRef = useRef(null);

  const showError = useCallback((msg) => {
    setErrorToast(msg);
    setTimeout(() => {
      setErrorToast(null);
    }, 4500);
  }, []);

  // Initialize Socket connection
  useEffect(() => {
    const s = io(SERVER_URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 15,
      reconnectionDelay: 1000
    });

    socketRef.current = s;
    setSocket(s);

    s.on('connect', () => {
      console.log('✅ Connected to chat server:', s.id);
      setIsConnected(true);
      setConnectionError(null);

      // Restore session if user exists
      const savedUser = localStorage.getItem('pulsechat_user');
      if (savedUser) {
        try {
          const parsed = JSON.parse(savedUser);
          s.emit('set_user', { username: parsed.username }, (res) => {
            if (res?.success) {
              setUser(res.user);
              const targetRoom = localStorage.getItem('pulsechat_room') || 'general';
              joinRoom(targetRoom, res.user.username);
            }
          });
        } catch (e) {
          console.error('Failed to parse saved user:', e);
        }
      }
    });

    s.on('disconnect', (reason) => {
      console.log('⚠️ Socket disconnected:', reason);
      setIsConnected(false);
    });

    s.on('connect_error', (err) => {
      console.error('Socket connection error:', err.message);
      setIsConnected(false);
      setConnectionError('Connecting to server...');
    });

    // Room list updates
    s.on('room_list', (updatedRooms) => {
      setRooms(updatedRooms);
    });

    // Historical messages from Firestore
    s.on('room_history', (data) => {
      if (data?.messages) {
        // Deduplicate messages and sort chronologically
        const seen = new Set();
        const unique = [];
        for (const m of data.messages) {
          if (!seen.has(m.id)) {
            seen.add(m.id);
            unique.push(m);
          }
        }
        unique.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
        setMessages(unique);
      }
      setIsLoadingHistory(false);
    });

    // Real-time message broadcast
    s.on('receive_message', (message) => {
      setMessages((prev) => {
        // Deduplicate live messages
        if (prev.some((m) => m.id === message.id)) {
          return prev;
        }
        return [...prev, message];
      });
    });

    // Active room users update
    s.on('room_users', (data) => {
      if (data?.users) {
        setRoomUsers(data.users);
      }
    });

    // Typing indicators
    s.on('user_typing', ({ username, isTyping }) => {
      setTypingUsers((prev) => {
        const next = new Set(prev);
        if (isTyping) {
          next.add(username);
        } else {
          next.delete(username);
        }
        return next;
      });
    });

    return () => {
      s.disconnect();
    };
  }, []);

  // Login handler
  const login = useCallback((username) => {
    return new Promise((resolve, reject) => {
      if (!socketRef.current) return reject(new Error('Socket not initialized'));

      socketRef.current.emit('set_user', { username }, (res) => {
        if (res?.success) {
          setUser(res.user);
          localStorage.setItem('pulsechat_user', JSON.stringify(res.user));
          // Join default room
          joinRoom('general', res.user.username);
          resolve(res.user);
        } else {
          reject(new Error(res?.error || 'Failed to login'));
        }
      });
    });
  }, []);

  // Join Room handler
  const joinRoom = useCallback((roomName, overrideUsername) => {
    return new Promise((resolve, reject) => {
      if (!socketRef.current) return reject(new Error('Socket not initialized'));

      const uname = overrideUsername || user?.username;
      setIsLoadingHistory(true);
      setTypingUsers(new Set());

      socketRef.current.emit('join_room', { room: roomName, username: uname }, (res) => {
        if (res?.success) {
          setCurrentRoom(res.room);
          localStorage.setItem('pulsechat_room', res.room);
          if (res.user) {
            setUser(res.user);
            localStorage.setItem('pulsechat_user', JSON.stringify(res.user));
          }
          if (res.messages) {
            const seen = new Set();
            const unique = [];
            for (const m of res.messages) {
              if (!seen.has(m.id)) {
                seen.add(m.id);
                unique.push(m);
              }
            }
            unique.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
            setMessages(unique);
          }
          setIsLoadingHistory(false);
          resolve(res);
        } else {
          setIsLoadingHistory(false);
          showError(res?.error || 'Failed to join room');
          reject(new Error(res?.error || 'Failed to join room'));
        }
      });
    });
  }, [user, showError]);

  // Leave room handler
  const leaveRoom = useCallback(() => {
    return new Promise((resolve) => {
      if (socketRef.current) {
        socketRef.current.emit('leave_room', {}, () => {
          setCurrentRoom(null);
          setMessages([]);
          setRoomUsers([]);
          setTypingUsers(new Set());
          localStorage.removeItem('pulsechat_room');
          resolve();
        });
      } else {
        resolve();
      }
    });
  }, []);

  // Create Room handler
  const createRoom = useCallback((name, description) => {
    return new Promise((resolve, reject) => {
      if (!socketRef.current) return reject(new Error('Socket not initialized'));

      socketRef.current.emit('create_room', { name, description }, (res) => {
        if (res?.success) {
          // Immediately join newly created room
          joinRoom(res.room.name);
          resolve(res.room);
        } else {
          showError(res?.error || 'Failed to create room');
          reject(new Error(res?.error || 'Failed to create room'));
        }
      });
    });
  }, [joinRoom, showError]);

  // Send Message handler
  const sendMessage = useCallback((text) => {
    return new Promise((resolve, reject) => {
      if (!socketRef.current || !currentRoom) {
        showError('Cannot send message: you have not joined a room.');
        return reject(new Error('Cannot send message: not in a room'));
      }

      socketRef.current.emit('send_message', { text, room: currentRoom }, (res) => {
        if (res?.success) {
          resolve(res.message);
        } else {
          showError(res?.error || 'Failed to deliver message');
          reject(new Error(res?.error || 'Failed to send message'));
        }
      });
    });
  }, [currentRoom, showError]);

  // Emit typing indicator
  const setTyping = useCallback((isTyping) => {
    if (socketRef.current && currentRoom) {
      socketRef.current.emit('typing', { isTyping });
    }
  }, [currentRoom]);

  // Logout handler
  const logout = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.emit('leave_room', {});
    }
    localStorage.removeItem('pulsechat_user');
    localStorage.removeItem('pulsechat_room');
    setUser(null);
    setCurrentRoom(null);
    setMessages([]);
    setRoomUsers([]);
    setTypingUsers(new Set());
  }, []);

  return (
    <SocketContext.Provider
      value={{
        socket,
        isConnected,
        connectionError,
        errorToast,
        user,
        currentRoom,
        rooms,
        messages,
        roomUsers,
        typingUsers: Array.from(typingUsers),
        isLoadingHistory,
        login,
        joinRoom,
        leaveRoom,
        createRoom,
        sendMessage,
        setTyping,
        logout,
        clearErrorToast: () => setErrorToast(null)
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useChat = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useChat must be used within a SocketProvider');
  }
  return context;
};
