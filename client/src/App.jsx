// client/src/App.jsx
import React, { useState } from 'react';
import { SocketProvider, useChat } from './context/SocketContext';
import { WelcomeScreen } from './components/WelcomeScreen';
import { Sidebar } from './components/Sidebar';
import { ChatHeader } from './components/ChatHeader';
import { ChatWindow } from './components/ChatWindow';
import { OnlineUsers } from './components/OnlineUsers';
import { MessageSquare } from 'lucide-react';

const ChatDashboard = () => {
  const { user, currentRoom, joinRoom, rooms } = useChat();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isUsersOpen, setIsUsersOpen] = useState(false);

  // If user has not signed in yet, render Welcome Screen
  if (!user) {
    return <WelcomeScreen />;
  }

  // If user signed in but no room selected (e.g. they left room)
  if (!currentRoom) {
    return (
      <div className="chat-layout">
        <Sidebar
          isOpen={true}
          onCloseMobile={() => {}}
        />
        <div className="chat-main" style={{ alignItems: 'center', justifyContent: 'center' }}>
          <div className="empty-chat-state">
            <div className="empty-icon-circle">
              <MessageSquare size={36} />
            </div>
            <h2 className="empty-title">Select a Chat Room</h2>
            <p className="empty-desc">
              Choose a room from the sidebar or create a new room to start messaging your team.
            </p>
            {rooms.length > 0 && (
              <button
                className="btn-primary"
                style={{ marginTop: '20px', width: 'auto', padding: '10px 20px' }}
                onClick={() => joinRoom(rooms[0].name)}
              >
                Join #{rooms[0].displayName || rooms[0].name}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const closeAllDrawers = () => {
    setIsSidebarOpen(false);
    setIsUsersOpen(false);
  };

  return (
    <div className="chat-layout">
      {/* Mobile Backdrop Overlay */}
      <div
        className={`mobile-backdrop ${isSidebarOpen || isUsersOpen ? 'open' : ''}`}
        onClick={closeAllDrawers}
      />

      {/* Left Sidebar (Rooms & Profile) */}
      <Sidebar
        isOpen={isSidebarOpen}
        onCloseMobile={() => setIsSidebarOpen(false)}
      />

      {/* Center Chat Area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', minWidth: 0 }}>
        <ChatHeader
          onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
          onToggleUsers={() => setIsUsersOpen(!isUsersOpen)}
          isUsersOpen={isUsersOpen}
        />
        <ChatWindow />
      </div>

      {/* Right Drawer (Online Users in current room) */}
      <OnlineUsers
        isOpen={isUsersOpen}
        onCloseMobile={() => setIsUsersOpen(false)}
      />
    </div>
  );
};

export default function App() {
  return (
    <SocketProvider>
      <div className="app-container">
        <ChatDashboard />
      </div>
    </SocketProvider>
  );
}
