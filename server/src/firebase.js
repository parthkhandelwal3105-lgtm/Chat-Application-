// server/src/firebase.js
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';
import path from 'path';

let db = null;
let isFirestoreAvailable = false;

// In-memory fallback database for when Firebase credentials are not yet configured
// or when offline, ensuring the application NEVER crashes and preserves 100% functionality.
class InMemoryFirestore {
  constructor() {
    this.rooms = new Map();
    this.messages = new Map(); // roomId -> Array<message>
  }

  async saveRoom(room) {
    this.rooms.set(room.name, {
      ...room,
      updatedAt: new Date().toISOString()
    });
    return room;
  }

  async getRooms() {
    return Array.from(this.rooms.values());
  }

  async saveMessage(message) {
    const roomId = message.roomId || message.room;
    if (!this.messages.has(roomId)) {
      this.messages.set(roomId, []);
    }
    const list = this.messages.get(roomId);
    // Prevent duplicate storage
    if (!list.some(m => m.id === message.id)) {
      list.push(message);
    }
    return message;
  }

  async getRoomMessages(roomId, limitCount = 100) {
    const list = this.messages.get(roomId) || [];
    return [...list]
      .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
      .slice(-limitCount);
  }
}

const inMemoryStore = new InMemoryFirestore();

/**
 * Initialize Firebase Admin SDK using environment variables or service account key.
 */
export function initFirebase() {
  try {
    if (getApps().length > 0) {
      db = getFirestore();
      isFirestoreAvailable = true;
      return { db, isFirestoreAvailable };
    }

    const {
      FIREBASE_PROJECT_ID,
      FIREBASE_CLIENT_EMAIL,
      FIREBASE_PRIVATE_KEY,
      FIREBASE_SERVICE_ACCOUNT_KEY
    } = process.env;

    let credential = null;

    // Option 1: Path to serviceAccountKey.json
    if (FIREBASE_SERVICE_ACCOUNT_KEY) {
      const resolvedPath = path.resolve(process.cwd(), FIREBASE_SERVICE_ACCOUNT_KEY);
      if (fs.existsSync(resolvedPath)) {
        const fileContent = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
        credential = cert(fileContent);
        console.log(`[Firebase] Loaded service account from ${resolvedPath}`);
      }
    }

    // Option 2: Individual environment variables
    if (!credential && FIREBASE_PROJECT_ID && FIREBASE_CLIENT_EMAIL && FIREBASE_PRIVATE_KEY) {
      // Correct newline formatting in private key string
      const formattedKey = FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n');
      credential = cert({
        projectId: FIREBASE_PROJECT_ID,
        clientEmail: FIREBASE_CLIENT_EMAIL,
        privateKey: formattedKey
      });
      console.log(`[Firebase] Initialized with environment variables for project: ${FIREBASE_PROJECT_ID}`);
    }

    if (credential) {
      initializeApp({
        credential,
        projectId: FIREBASE_PROJECT_ID
      });
      db = getFirestore();
      isFirestoreAvailable = true;
      console.log('✅ [Firebase] Cloud Firestore connected successfully.');
    } else if (process.env.FIRESTORE_EMULATOR_HOST && FIREBASE_PROJECT_ID) {
      initializeApp({ projectId: FIREBASE_PROJECT_ID });
      db = getFirestore();
      isFirestoreAvailable = true;
      console.log(`✅ [Firebase] Connected to Firestore Emulator at ${process.env.FIRESTORE_EMULATOR_HOST}`);
    } else {
      console.log('ℹ️ [Firebase] No credentials found in .env. Running with in-memory persistence layer.');
      isFirestoreAvailable = false;
    }
  } catch (err) {
    console.error('⚠️ [Firebase] Initialization failed:', err.message);
    console.log('ℹ️ [Firebase] Falling back to in-memory persistence layer (server will continue running safely).');
    isFirestoreAvailable = false;
  }

  return { db, isFirestoreAvailable };
}

/**
 * Save or update a room document in Firestore.
 */
export async function saveRoomToFirestore(room) {
  // Always update in-memory store
  await inMemoryStore.saveRoom(room);

  if (!isFirestoreAvailable || !db) return room;

  try {
    const roomId = room.name;
    const roomRef = db.collection('rooms').doc(roomId);

    const roomData = {
      roomId,
      name: room.name,
      displayName: room.displayName || room.name,
      description: room.description || '',
      createdAt: room.createdAt || new Date().toISOString(),
      isCustom: Boolean(room.isCustom),
      updatedAt: new Date().toISOString(),
      metadata: {
        createdBy: room.createdBy || 'system',
        topic: room.description || ''
      }
    };

    await roomRef.set(roomData, { merge: true });
    return roomData;
  } catch (err) {
    console.error(`⚠️ [Firestore] Failed to save room "${room.name}":`, err.message);
    return room;
  }
}

/**
 * Fetch all rooms from Firestore.
 */
export async function getRoomsFromFirestore() {
  if (!isFirestoreAvailable || !db) {
    return inMemoryStore.getRooms();
  }

  try {
    const snapshot = await db.collection('rooms').get();
    if (snapshot.empty) {
      return inMemoryStore.getRooms();
    }

    const rooms = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      rooms.push({
        name: data.name || data.roomId || doc.id,
        displayName: data.displayName || data.name || doc.id,
        description: data.description || '',
        createdAt: data.createdAt || new Date().toISOString(),
        isCustom: Boolean(data.isCustom)
      });
    });

    // Also update in-memory store with fetched rooms
    for (const r of rooms) {
      await inMemoryStore.saveRoom(r);
    }

    return rooms;
  } catch (err) {
    console.error('⚠️ [Firestore] Failed to fetch rooms:', err.message);
    return inMemoryStore.getRooms();
  }
}

/**
 * Save a chat message to Firestore.
 */
export async function saveMessageToFirestore(message) {
  const roomId = message.roomId || message.room;

  // Always keep in in-memory store for instant sync
  await inMemoryStore.saveMessage({ ...message, roomId });

  if (!isFirestoreAvailable || !db) {
    return message;
  }

  try {
    const messageId = message.id;
    const messageDoc = {
      id: messageId,
      sender: message.sender || 'Anonymous',
      senderId: message.senderId || null,
      roomId: roomId,
      text: message.text || '',
      timestamp: message.timestamp || new Date().toISOString(),
      type: message.type || 'user',
      avatarColor: message.avatarColor || '#6366f1'
    };

    // Store in rooms/{roomId}/messages/{messageId}
    await db
      .collection('rooms')
      .doc(roomId)
      .collection('messages')
      .doc(messageId)
      .set(messageDoc);

    return messageDoc;
  } catch (err) {
    console.error(`⚠️ [Firestore] Failed to save message "${message.id}":`, err.message);
    return message;
  }
}

/**
 * Retrieve messages for a chat room in chronological order.
 */
export async function getRoomMessagesFromFirestore(roomId, limitCount = 100) {
  if (!isFirestoreAvailable || !db) {
    return inMemoryStore.getRoomMessages(roomId, limitCount);
  }

  try {
    const messagesRef = db
      .collection('rooms')
      .doc(roomId)
      .collection('messages');

    // Query messages ordered by timestamp ascending
    const snapshot = await messagesRef
      .orderBy('timestamp', 'asc')
      .limitToLast(limitCount)
      .get();

    if (snapshot.empty) {
      // Fallback to in-memory if Firestore has no messages yet
      return inMemoryStore.getRoomMessages(roomId, limitCount);
    }

    const messages = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      messages.push({
        id: data.id || doc.id,
        sender: data.sender,
        senderId: data.senderId,
        roomId: data.roomId || roomId,
        room: data.roomId || roomId,
        text: data.text,
        timestamp: data.timestamp,
        type: data.type || 'user',
        avatarColor: data.avatarColor || '#6366f1'
      });
    });

    // Sort chronologically ascending
    messages.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    // Keep in-memory store synchronized
    for (const m of messages) {
      await inMemoryStore.saveMessage(m);
    }

    return messages;
  } catch (err) {
    console.error(`⚠️ [Firestore] Failed to load messages for room "${roomId}":`, err.message);
    return inMemoryStore.getRoomMessages(roomId, limitCount);
  }
}

/**
 * Seed default rooms if they do not exist.
 */
export async function syncDefaultRooms(defaultRooms) {
  for (const room of defaultRooms) {
    await saveRoomToFirestore(room);
  }
}

export function isFirestoreConnected() {
  return isFirestoreAvailable;
}
