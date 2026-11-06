// server/src/index.js
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { roomManager } from './roomManager.js';
import { initFirebase, isFirestoreConnected } from './firebase.js';

dotenv.config();

const PORT = process.env.PORT || 5000;
const app = express();

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST']
}));
app.use(express.json());

// API Endpoints
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    firestore: isFirestoreConnected() ? 'connected' : 'in-memory-fallback'
  });
});

app.get('/api/rooms', (req, res) => {
  res.json(roomManager.getRooms());
});

app.get('/api/rooms/:roomId/messages', async (req, res) => {
  try {
    const { roomId } = req.params;
    const messages = await roomManager.getRoomHistory(roomId);
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const server = http.createServer(app);

// Configure Socket.IO
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Broadcast updated room list to all connected sockets
function broadcastRoomList() {
  io.emit('room_list', roomManager.getRooms());
}

// Broadcast updated user list for a specific room
function broadcastRoomUsers(roomName) {
  const users = roomManager.getUsersInRoom(roomName);
  io.to(roomName).emit('room_users', {
    room: roomName,
    users
  });
}

io.on('connection', (socket) => {
  console.log(`[Socket Connected] ID: ${socket.id}`);

  // Send current rooms on initial connection
  socket.emit('room_list', roomManager.getRooms());

  // Handle User Registration
  socket.on('set_user', (data, callback) => {
    try {
      const username = (data?.username || '').trim();
      if (!username) {
        if (callback) callback({ success: false, error: 'Username is required' });
        return;
      }
      const user = roomManager.registerUser(socket.id, username);
      console.log(`[User Registered] ${user.username} (${socket.id})`);
      if (callback) callback({ success: true, user });
    } catch (err) {
      if (callback) callback({ success: false, error: err.message });
    }
  });

  // Handle Room Creation
  socket.on('create_room', async (data, callback) => {
    try {
      const user = roomManager.getUser(socket.id);
      const { name, description } = data || {};
      if (!name || !name.trim()) {
        if (callback) callback({ success: false, error: 'Room name is required' });
        return;
      }
      const room = await roomManager.createRoom(name, description, user?.username || 'anonymous');
      console.log(`[Room Created] ${room.name}`);
      broadcastRoomList();
      if (callback) callback({ success: true, room });
    } catch (err) {
      if (callback) callback({ success: false, error: err.message });
    }
  });

  // Handle Joining Room
  socket.on('join_room', async (data, callback) => {
    try {
      const { username, room: roomName } = data || {};
      const cleanRoom = (roomName || 'general').toLowerCase().trim();

      let user = roomManager.getUser(socket.id);
      if (!user && username) {
        user = roomManager.registerUser(socket.id, username);
      }

      if (!user) {
        if (callback) callback({ success: false, error: 'Please set your username first' });
        return;
      }

      // If user is already in a room, leave it first
      if (user.currentRoom && user.currentRoom !== cleanRoom) {
        const oldRoom = user.currentRoom;
        socket.leave(oldRoom);

        // Clear typing status in old room
        roomManager.setUserTyping(oldRoom, user.username, false);
        socket.to(oldRoom).emit('user_typing', {
          username: user.username,
          isTyping: false
        });

        // System message for leaving old room
        const leaveMsg = await roomManager.addMessage(oldRoom, {
          type: 'system',
          text: `${user.username} left the room.`,
          sender: 'System'
        });
        io.to(oldRoom).emit('receive_message', leaveMsg);
        broadcastRoomUsers(oldRoom);
      }

      // Join new room
      socket.join(cleanRoom);
      await roomManager.joinRoom(socket.id, cleanRoom);

      console.log(`[User Joined Room] ${user.username} joined #${cleanRoom}`);

      // Retrieve persistent message history from Firestore / memory
      const messages = await roomManager.getRoomHistory(cleanRoom);
      socket.emit('room_history', {
        room: cleanRoom,
        messages
      });

      // System notification to the room
      const joinMsg = await roomManager.addMessage(cleanRoom, {
        type: 'system',
        text: `${user.username} joined the room.`,
        sender: 'System'
      });
      io.to(cleanRoom).emit('receive_message', joinMsg);

      // Update room users for everyone in that room
      broadcastRoomUsers(cleanRoom);

      // Update global room counts
      broadcastRoomList();

      if (callback) {
        callback({
          success: true,
          room: cleanRoom,
          user,
          messages
        });
      }
    } catch (err) {
      console.error('[Join Room Error]', err);
      if (callback) callback({ success: false, error: err.message });
    }
  });

  // Handle Sending Message
  socket.on('send_message', async (data, callback) => {
    try {
      const user = roomManager.getUser(socket.id);
      if (!user) {
        if (callback) callback({ success: false, error: 'User not registered. Please sign in.' });
        return;
      }

      const { text, room } = data || {};
      const targetRoom = (room || user.currentRoom || '').toLowerCase().trim();

      // SECURITY: Validate that the user is actually a member of the room!
      if (!user.currentRoom || user.currentRoom !== targetRoom) {
        if (callback) {
          callback({
            success: false,
            error: 'Permission denied: You must be an active member of this room to send messages.'
          });
        }
        return;
      }

      const cleanText = (text || '').trim();
      if (!cleanText) {
        if (callback) callback({ success: false, error: 'Message cannot be empty' });
        return;
      }

      if (cleanText.length > 1000) {
        if (callback) callback({ success: false, error: 'Message is too long (max 1000 characters)' });
        return;
      }

      // Automatically reset typing state for sender
      roomManager.setUserTyping(targetRoom, user.username, false);
      socket.to(targetRoom).emit('user_typing', {
        username: user.username,
        isTyping: false
      });

      const message = await roomManager.addMessage(targetRoom, {
        type: 'user',
        text: cleanText,
        sender: user.username,
        senderId: user.socketId,
        avatarColor: user.avatarColor
      });

      // Deliver message only to users in that room
      io.to(targetRoom).emit('receive_message', message);

      if (callback) callback({ success: true, message });
    } catch (err) {
      console.error('[Send Message Error]', err);
      if (callback) callback({ success: false, error: err.message });
    }
  });

  // Handle Typing Indicator
  socket.on('typing', (data) => {
    const user = roomManager.getUser(socket.id);
    if (!user || !user.currentRoom) return;

    const isTyping = Boolean(data?.isTyping);
    roomManager.setUserTyping(user.currentRoom, user.username, isTyping);

    // Broadcast only to users in the same room (excluding sender)
    socket.to(user.currentRoom).emit('user_typing', {
      username: user.username,
      isTyping
    });
  });

  // Handle Leaving Room
  socket.on('leave_room', async (data, callback) => {
    try {
      const result = roomManager.leaveRoom(socket.id);
      if (result) {
        const { user, previousRoom } = result;
        socket.leave(previousRoom);

        console.log(`[User Left Room] ${user.username} left #${previousRoom}`);

        // Clear typing
        socket.to(previousRoom).emit('user_typing', {
          username: user.username,
          isTyping: false
        });

        const leaveMsg = await roomManager.addMessage(previousRoom, {
          type: 'system',
          text: `${user.username} left the room.`,
          sender: 'System'
        });
        io.to(previousRoom).emit('receive_message', leaveMsg);

        broadcastRoomUsers(previousRoom);
        broadcastRoomList();
      }

      if (callback) callback({ success: true });
    } catch (err) {
      if (callback) callback({ success: false, error: err.message });
    }
  });

  // Handle Disconnection
  socket.on('disconnect', async () => {
    console.log(`[Socket Disconnected] ID: ${socket.id}`);
    const user = roomManager.removeUser(socket.id);

    if (user && user.currentRoom) {
      const room = user.currentRoom;

      // Clear typing
      io.to(room).emit('user_typing', {
        username: user.username,
        isTyping: false
      });

      const leaveMsg = await roomManager.addMessage(room, {
        type: 'system',
        text: `${user.username} disconnected.`,
        sender: 'System'
      });
      io.to(room).emit('receive_message', leaveMsg);

      broadcastRoomUsers(room);
      broadcastRoomList();
    }
  });
});

// Initialize database and start server
async function startServer() {
  initFirebase();
  await roomManager.init();

  server.listen(PORT, () => {
    console.log(`🚀 Chat Server running on http://localhost:${PORT}`);
  });
}

startServer();
