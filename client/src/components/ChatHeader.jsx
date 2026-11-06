// client/src/components/ChatHeader.jsx
import React from 'react';
import { useChat } from '../context/SocketContext';
import { Menu, Users, Hash, LogOut, Wifi, WifiOff } from 'lucide-react';

export const ChatHeader = ({
  onToggleSidebar,
  onToggleUsers,
  isUsersOpen
}) => {
  const { currentRoom, rooms, roomUsers, leaveRoom, isConnected } = useChat();

  const currentRoomData = rooms.find((r) => r.name === currentRoom);
  const displayName = currentRoomData?.displayName || currentRoom || 'Select a Room';
  const description = currentRoomData?.description || 'Active chat room';

  return (
    <header className="chat-header">
      <div className="header-left">
        <button
          className="mobile-menu-btn"
          onClick={onToggleSidebar}
          aria-label="Open sidebar"
        >
          <Menu size={20} />
        </button>

        <div className="room-title-info">
          <div className="room-title-row">
            <Hash size={18} color="var(--primary)" />
            <span className="room-header-name">{displayName}</span>
            {!isConnected && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  color: '#f87171',
                  fontSize: '11px',
                  background: 'rgba(239, 68, 68, 0.15)',
                  padding: '2px 8px',
                  borderRadius: '12px'
                }}
                title="Disconnected from server"
              >
                <WifiOff size={12} />
                Offline
              </span>
            )}
          </div>
          <div className="room-header-desc">{description}</div>
        </div>
      </div>

      <div className="header-right">
        {/* Online Users Pill Button */}
        <button
          className={`pill-btn ${isUsersOpen ? 'active' : ''}`}
          onClick={onToggleUsers}
          title="Toggle online members"
        >
          <Users size={15} />
          <span>{roomUsers.length}</span>
        </button>

        {/* Leave Room Button */}
        <button
          className="leave-room-btn"
          onClick={leaveRoom}
          title="Leave current room"
        >
          <LogOut size={16} />
          <span style={{ display: 'none', md: 'inline' }}>Leave</span>
        </button>
      </div>
    </header>
  );
};
