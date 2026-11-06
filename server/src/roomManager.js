// server/src/roomManager.js
import {
  saveRoomToFirestore,
  getRoomsFromFirestore,
  saveMessageToFirestore,
  getRoomMessagesFromFirestore,
  syncDefaultRooms
} from './firebase.js';

// Pre-seeded default rooms with clean topics
const DEFAULT_ROOMS = [
  { name: 'general', displayName: 'General', description: 'General discussion and welcoming new members' },
  { name: 'technology', displayName: 'Technology', description: 'Coding, gadgets, AI, and dev talk' },
  { name: 'random', displayName: 'Random', description: 'Casual banter, memes, and fun topics' },
  { name: 'gaming', displayName: 'Gaming', description: 'Video games, esports, and game recommendations' },
  { name: 'music', displayName: 'Music & Arts', description: 'Share tracks, playlists, and creative vibes' }
];

const AVATAR_COLORS = [
  '#6366f1', // Indigo
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#f43f5e', // Rose
  '#f97316', // Orange
  '#eab308', // Amber
  '#10b981', // Emerald
  '#06b6d4', // Cyan
  '#3b82f6', // Blue
  '#14b8a6', // Teal
];

class RoomManager {
  constructor() {
    // Map<socketId, { socketId, username, currentRoom, avatarColor, joinedAt } >
    this.users = new Map();

    // Map<roomName, { name, displayName, description, createdAt, isCustom } >
    this.rooms = new Map();

    // Map<roomName, Array<message> > (in-memory cache for ultra-fast broadcasts)
    this.messages = new Map();

    // Map<roomName, Set<username> > (currently typing users per room)
    this.typing = new Map();

    // Initialize default rooms in memory
    DEFAULT_ROOMS.forEach(room => {
      this.rooms.set(room.name, {
        ...room,
        createdAt: new Date().toISOString(),
        isCustom: false
      });
      this.messages.set(room.name, []);
      this.typing.set(room.name, new Set());
    });
  }

  /**
   * Initialize Firestore connection and synchronize rooms.
   */
  async init() {
    try {
      // Sync default rooms to Firestore
      await syncDefaultRooms(DEFAULT_ROOMS);

      // Load all persisted rooms from Firestore
      const persistedRooms = await getRoomsFromFirestore();
      for (const room of persistedRooms) {
        if (!this.rooms.has(room.name)) {
          this.rooms.set(room.name, room);
        }
        if (!this.messages.has(room.name)) {
          this.messages.set(room.name, []);
        }
        if (!this.typing.has(room.name)) {
          this.typing.set(room.name, new Set());
        }
      }
      console.log(`[RoomManager] Initialized with ${this.rooms.size} rooms.`);
    } catch (err) {
      console.error('[RoomManager] Init sync warning:', err.message);
    }
  }

  // --- User Management ---
  registerUser(socketId, username) {
    const cleanUsername = (username || '').trim();
    if (!cleanUsername || cleanUsername.length < 2) {
      throw new Error('Username must be at least 2 characters.');
    }
    if (cleanUsername.length > 25) {
      throw new Error('Username must not exceed 25 characters.');
    }

    // Deterministic avatar color based on username
    let hash = 0;
    for (let i = 0; i < cleanUsername.length; i++) {
      hash = cleanUsername.charCodeAt(i) + ((hash << 5) - hash);
    }
    const colorIndex = Math.abs(hash) % AVATAR_COLORS.length;
    const avatarColor = AVATAR_COLORS[colorIndex];

    const user = {
      socketId,
      username: cleanUsername,
      currentRoom: null,
      avatarColor,
      joinedAt: new Date().toISOString()
    };

    this.users.set(socketId, user);
    return user;
  }

  getUser(socketId) {
    return this.users.get(socketId) || null;
  }

  removeUser(socketId) {
    const user = this.users.get(socketId);
    if (user) {
      // Clear typing in their room if typing
      if (user.currentRoom && this.typing.has(user.currentRoom)) {
        this.typing.get(user.currentRoom).delete(user.username);
      }
      this.users.delete(socketId);
    }
    return user;
  }

  // --- Room Management ---
  getRooms() {
    const roomList = [];
    for (const [name, room] of this.rooms.entries()) {
      const activeUsersCount = this.getUsersInRoom(name).length;
      roomList.push({
        ...room,
        userCount: activeUsersCount
      });
    }
    return roomList;
  }

  async createRoom(rawName, description = '', createdBy = 'user') {
    const cleanName = (rawName || '').toLowerCase().trim().replace(/[^a-z0-9_-]/g, '-');
    if (!cleanName || cleanName.length < 2) {
      throw new Error('Room name must be at least 2 characters (alphanumeric, hyphens, underscores).');
    }
    if (cleanName.length > 30) {
      throw new Error('Room name must not exceed 30 characters.');
    }

    if (this.rooms.has(cleanName)) {
      return this.rooms.get(cleanName);
    }

    const newRoom = {
      name: cleanName,
      displayName: rawName.trim(),
      description: (description || '').trim() || 'Custom community room',
      createdAt: new Date().toISOString(),
      isCustom: true,
      createdBy
    };

    this.rooms.set(cleanName, newRoom);
    if (!this.messages.has(cleanName)) {
      this.messages.set(cleanName, []);
    }
    if (!this.typing.has(cleanName)) {
      this.typing.set(cleanName, new Set());
    }

    // Persist room to Firestore
    await saveRoomToFirestore(newRoom);

    return newRoom;
  }

  roomExists(roomName) {
    return this.rooms.has(roomName);
  }

  async joinRoom(socketId, roomName) {
    const user = this.users.get(socketId);
    if (!user) return null;

    const cleanRoom = (roomName || 'general').toLowerCase().trim();

    if (!this.rooms.has(cleanRoom)) {
      // Auto-create room if not present
      await this.createRoom(cleanRoom);
    }

    user.currentRoom = cleanRoom;
    return user;
  }

  leaveRoom(socketId) {
    const user = this.users.get(socketId);
    if (!user || !user.currentRoom) return null;

    const previousRoom = user.currentRoom;
    if (this.typing.has(previousRoom)) {
      this.typing.get(previousRoom).delete(user.username);
    }

    user.currentRoom = null;
    return { user, previousRoom };
  }

  getUsersInRoom(roomName) {
    const members = [];
    for (const user of this.users.values()) {
      if (user.currentRoom === roomName) {
        members.push({
          socketId: user.socketId,
          username: user.username,
          avatarColor: user.avatarColor,
          joinedAt: user.joinedAt
        });
      }
    }
    return members;
  }

  // --- Typing Indicator Management ---
  setUserTyping(roomName, username, isTyping) {
    if (!this.typing.has(roomName)) {
      this.typing.set(roomName, new Set());
    }
    const roomTypers = this.typing.get(roomName);
    if (isTyping) {
      roomTypers.add(username);
    } else {
      roomTypers.delete(username);
    }
    return Array.from(roomTypers);
  }

  getTypingUsers(roomName) {
    if (!this.typing.has(roomName)) return [];
    return Array.from(this.typing.get(roomName));
  }

  // --- Message Management & Firestore Integration ---
  async addMessage(roomName, messageData) {
    if (!this.messages.has(roomName)) {
      this.messages.set(roomName, []);
    }

    const roomMsgs = this.messages.get(roomName);
    const message = {
      id: messageData.id || `msg_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      roomId: roomName,
      room: roomName,
      timestamp: messageData.timestamp || new Date().toISOString(),
      ...messageData
    };

    // Prevent duplicate in cache
    if (!roomMsgs.some(m => m.id === message.id)) {
      roomMsgs.push(message);
    }

    // Keep memory lean
    if (roomMsgs.length > 150) {
      roomMsgs.shift();
    }

    // Persist to Firestore asynchronously
    try {
      await saveMessageToFirestore(message);
    } catch (err) {
      console.error(`[RoomManager] Firestore save error for message ${message.id}:`, err.message);
    }

    return message;
  }

  getRoomMessages(roomName) {
    return this.messages.get(roomName) || [];
  }

  /**
   * Retrieve message history for a room from Firestore (with memory cache fallback).
   */
  async getRoomHistory(roomName, limit = 100) {
    try {
      const persisted = await getRoomMessagesFromFirestore(roomName, limit);
      if (persisted && persisted.length > 0) {
        // Merge into in-memory cache to guarantee fast access
        this.messages.set(roomName, persisted);
        return persisted;
      }
    } catch (err) {
      console.error(`[RoomManager] Error reading Firestore messages for ${roomName}:`, err.message);
    }

    // Return in-memory cached messages
    return this.messages.get(roomName) || [];
  }
}

export const roomManager = new RoomManager();
