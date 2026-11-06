// server/test-socket.js
import http from 'http';
import express from 'express';
import { Server } from 'socket.io';
import { io as Client } from '../client/node_modules/socket.io-client/build/esm/index.js';
import { roomManager } from './src/roomManager.js';
import { initFirebase } from './src/firebase.js';

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

function broadcastRoomList() {
  io.emit('room_list', roomManager.getRooms());
}
function broadcastRoomUsers(roomName) {
  const users = roomManager.getUsersInRoom(roomName);
  io.to(roomName).emit('room_users', { room: roomName, users });
}

io.on('connection', (socket) => {
  socket.emit('room_list', roomManager.getRooms());

  socket.on('set_user', (data, callback) => {
    try {
      const user = roomManager.registerUser(socket.id, data.username);
      if (callback) callback({ success: true, user });
    } catch (err) {
      if (callback) callback({ success: false, error: err.message });
    }
  });

  socket.on('create_room', async (data, callback) => {
    try {
      const room = await roomManager.createRoom(data.name, data.description);
      broadcastRoomList();
      if (callback) callback({ success: true, room });
    } catch (err) {
      if (callback) callback({ success: false, error: err.message });
    }
  });

  socket.on('join_room', async (data, callback) => {
    try {
      const { username, room: roomName } = data || {};
      const cleanRoom = (roomName || 'general').toLowerCase().trim();
      let user = roomManager.getUser(socket.id);
      if (!user && username) {
        user = roomManager.registerUser(socket.id, username);
      }

      if (user.currentRoom && user.currentRoom !== cleanRoom) {
        const oldRoom = user.currentRoom;
        socket.leave(oldRoom);
        roomManager.setUserTyping(oldRoom, user.username, false);
        socket.to(oldRoom).emit('user_typing', { username: user.username, isTyping: false });

        const leaveMsg = await roomManager.addMessage(oldRoom, {
          type: 'system',
          text: `${user.username} left the room.`,
          sender: 'System'
        });
        io.to(oldRoom).emit('receive_message', leaveMsg);
        broadcastRoomUsers(oldRoom);
      }

      socket.join(cleanRoom);
      await roomManager.joinRoom(socket.id, cleanRoom);

      const messages = await roomManager.getRoomHistory(cleanRoom);
      socket.emit('room_history', { room: cleanRoom, messages });

      const joinMsg = await roomManager.addMessage(cleanRoom, {
        type: 'system',
        text: `${user.username} joined the room.`,
        sender: 'System'
      });
      io.to(cleanRoom).emit('receive_message', joinMsg);
      broadcastRoomUsers(cleanRoom);
      broadcastRoomList();

      if (callback) callback({ success: true, room: cleanRoom, user, messages });
    } catch (err) {
      if (callback) callback({ success: false, error: err.message });
    }
  });

  socket.on('send_message', async (data, callback) => {
    try {
      const user = roomManager.getUser(socket.id);
      if (!user) {
        if (callback) callback({ success: false, error: 'User not registered' });
        return;
      }
      const { text, room } = data || {};
      const targetRoom = (room || user.currentRoom || '').toLowerCase().trim();

      // SECURITY CHECK: Verify room membership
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

      const message = await roomManager.addMessage(targetRoom, {
        type: 'user',
        text: cleanText,
        sender: user.username,
        senderId: user.socketId,
        avatarColor: user.avatarColor
      });

      io.to(targetRoom).emit('receive_message', message);
      if (callback) callback({ success: true, message });
    } catch (err) {
      if (callback) callback({ success: false, error: err.message });
    }
  });

  socket.on('typing', (data) => {
    const user = roomManager.getUser(socket.id);
    if (!user || !user.currentRoom) return;
    const isTyping = Boolean(data?.isTyping);
    roomManager.setUserTyping(user.currentRoom, user.username, isTyping);
    socket.to(user.currentRoom).emit('user_typing', {
      username: user.username,
      isTyping
    });
  });

  socket.on('leave_room', async (data, callback) => {
    try {
      const result = roomManager.leaveRoom(socket.id);
      if (result) {
        const { user, previousRoom } = result;
        socket.leave(previousRoom);
        socket.to(previousRoom).emit('user_typing', { username: user.username, isTyping: false });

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

  socket.on('disconnect', async () => {
    const user = roomManager.removeUser(socket.id);
    if (user && user.currentRoom) {
      const room = user.currentRoom;
      io.to(room).emit('user_typing', { username: user.username, isTyping: false });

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

async function runTests() {
  initFirebase();
  await roomManager.init();

  await new Promise((res) => server.listen(5099, res));
  console.log('Test Server listening on port 5099');

  const createClient = () => {
    return Client('http://localhost:5099', { transports: ['websocket'] });
  };

  const alice = createClient();
  const bob = createClient();
  const charlie = createClient();

  // Wait for connections
  await Promise.all([
    new Promise(r => alice.on('connect', r)),
    new Promise(r => bob.on('connect', r)),
    new Promise(r => charlie.on('connect', r))
  ]);
  console.log('✔ All 3 test clients connected to server');

  // 1. Register users
  await new Promise(r => alice.emit('set_user', { username: 'Alice' }, r));
  await new Promise(r => bob.emit('set_user', { username: 'Bob' }, r));
  await new Promise(r => charlie.emit('set_user', { username: 'Charlie' }, r));
  console.log('✔ Users registered');

  // 2. Alice and Bob join 'general'
  await new Promise(r => alice.emit('join_room', { room: 'general' }, r));
  await new Promise(r => bob.emit('join_room', { room: 'general' }, r));
  console.log('✔ Alice and Bob joined #general');

  // 3. Charlie joins 'technology'
  await new Promise(r => charlie.emit('join_room', { room: 'technology' }, r));
  console.log('✔ Charlie joined #technology');

  // 4. Test real-time message broadcasting and room isolation
  let bobReceived = false;
  let charlieReceived = false;

  bob.on('receive_message', (msg) => {
    if (msg.text === 'Hello General!') bobReceived = true;
  });

  charlie.on('receive_message', (msg) => {
    if (msg.text === 'Hello General!') charlieReceived = true;
  });

  await new Promise(r => alice.emit('send_message', { text: 'Hello General!', room: 'general' }, r));
  await new Promise(r => setTimeout(r, 200));

  if (!bobReceived) {
    throw new Error('FAILED: Bob did not receive Alice\'s message in general');
  }
  if (charlieReceived) {
    throw new Error('FAILED: Room isolation failed! Charlie received a message from general');
  }
  console.log('✔ Real-time message broadcast & room isolation verified!');

  // 5. Test Firestore Message Persistence and Retrieval
  const history = await roomManager.getRoomHistory('general');
  const found = history.some(m => m.text === 'Hello General!');
  if (!found) {
    throw new Error('FAILED: Message was not persisted in database history');
  }
  console.log('✔ Message persistence & history retrieval verified!');

  // 6. Test Security: Reject message if sender is not a member of the room
  let securityCheckPassed = false;
  await new Promise(r => {
    charlie.emit('send_message', { text: 'Unauthorized post', room: 'general' }, (res) => {
      if (!res.success && res.error.includes('Permission denied')) {
        securityCheckPassed = true;
      }
      r();
    });
  });

  if (!securityCheckPassed) {
    throw new Error('FAILED: Security check failed! User in another room was able to send message');
  }
  console.log('✔ Server-side room membership validation verified (unauthorized post blocked)!');

  // 7. Test Typing Indicator
  let typingNotified = false;
  bob.on('user_typing', (data) => {
    if (data.username === 'Alice' && data.isTyping) {
      typingNotified = true;
    }
  });

  alice.emit('typing', { isTyping: true });
  await new Promise(r => setTimeout(r, 200));

  if (!typingNotified) {
    throw new Error('FAILED: Bob was not notified that Alice is typing');
  }
  console.log('✔ Real-time typing indicator verified!');

  // 8. Custom room creation
  let createdRoomResult = null;
  await new Promise(r => alice.emit('create_room', { name: 'ai-chat', description: 'AI talk' }, res => {
    createdRoomResult = res;
    r();
  }));

  if (!createdRoomResult || !createdRoomResult.success || createdRoomResult.room.name !== 'ai-chat') {
    throw new Error('FAILED: Room creation test failed');
  }
  console.log('✔ Custom room creation verified (#ai-chat)');

  // 9. Leaving room test
  let bobLeftNotified = false;
  alice.on('receive_message', (msg) => {
    if (msg.type === 'system' && msg.text.includes('Bob left')) {
      bobLeftNotified = true;
    }
  });

  await new Promise(r => bob.emit('leave_room', {}, r));
  await new Promise(r => setTimeout(r, 200));

  if (!bobLeftNotified) {
    throw new Error('FAILED: Alice was not notified when Bob left the room');
  }
  console.log('✔ Leave room notification verified');

  // 10. Test that Bob CANNOT send messages after leaving
  let bobBlockedAfterLeave = false;
  await new Promise(r => {
    bob.emit('send_message', { text: 'I am no longer here', room: 'general' }, (res) => {
      if (!res.success && res.error.includes('Permission denied')) {
        bobBlockedAfterLeave = true;
      }
      r();
    });
  });

  if (!bobBlockedAfterLeave) {
    throw new Error('FAILED: User was able to send message after leaving room');
  }
  console.log('✔ Users cannot send messages after leaving room verified!');

  // 11. Test Browser Refresh / Reconnection History Persistence
  alice.disconnect();
  const aliceReconnected = createClient();
  await new Promise(r => aliceReconnected.on('connect', r));
  let reconnectedHistory = [];
  await new Promise(r => {
    aliceReconnected.emit('join_room', { username: 'Alice', room: 'general' }, (res) => {
      reconnectedHistory = res.messages || [];
      r();
    });
  });

  const reconnectedFound = reconnectedHistory.some(m => m.text === 'Hello General!');
  if (!reconnectedFound) {
    throw new Error('FAILED: Reconnected client did not receive persisted room history');
  }
  console.log('✔ Reconnection / refresh history retrieval verified!');

  // Cleanup
  aliceReconnected.disconnect();
  bob.disconnect();
  charlie.disconnect();
  server.close();

  console.log('\n🎉 ALL 11 REAL-TIME SOCKET & FIRESTORE INTEGRATION TESTS PASSED! 🎉\n');
  process.exit(0);
}

runTests().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
