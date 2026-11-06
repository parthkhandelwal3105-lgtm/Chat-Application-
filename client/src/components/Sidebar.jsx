// client/src/components/Sidebar.jsx
import React, { useState } from 'react';
import { useChat } from '../context/SocketContext';
import { Hash, Plus, Search, MessageSquare, LogOut, X } from 'lucide-react';
import { Avatar } from './Avatar';
import { CreateRoomModal } from './CreateRoomModal';

export const Sidebar = ({ isOpen, onCloseMobile }) => {
  const { rooms, currentRoom, joinRoom, user, logout } = useChat();
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Filter rooms according to search
  const filteredRooms = rooms.filter((r) => {
    const term = searchTerm.toLowerCase();
    return (
      r.name.toLowerCase().includes(term) ||
      (r.displayName && r.displayName.toLowerCase().includes(term)) ||
      (r.description && r.description.toLowerCase().includes(term))
    );
  });

  const handleSelectRoom = (roomName) => {
    if (roomName !== currentRoom) {
      joinRoom(roomName);
    }
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

  return (
    <>
      <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
        {/* Brand Header */}
        <div className="sidebar-header">
          <div className="logo-area">
            <div className="logo-badge">
              <MessageSquare size={18} />
            </div>
            <span className="brand-text">PulseChat</span>
          </div>
          {onCloseMobile && (
            <button
              className="mobile-menu-btn"
              onClick={onCloseMobile}
              style={{ display: 'flex' }}
              aria-label="Close Sidebar"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Search Rooms Input */}
        <div className="sidebar-search-box">
          <div className="search-input-wrapper">
            <Search size={14} className="search-icon" />
            <input
              type="text"
              className="search-input"
              placeholder="Search rooms..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {/* Rooms List Section */}
        <div className="sidebar-rooms-section">
          <div className="section-label-row">
            <span>Rooms ({filteredRooms.length})</span>
            <button
              className="add-room-btn"
              onClick={() => setIsModalOpen(true)}
              title="Create new room"
              aria-label="Create new room"
            >
              <Plus size={14} />
            </button>
          </div>

          <div className="room-list">
            {filteredRooms.length === 0 ? (
              <div style={{
                padding: '24px 12px',
                textAlign: 'center',
                color: 'var(--text-dim)',
                fontSize: '13px'
              }}>
                No rooms match "{searchTerm}"
              </div>
            ) : (
              filteredRooms.map((room) => {
                const isActive = currentRoom === room.name;
                return (
                  <button
                    key={room.name}
                    className={`room-item ${isActive ? 'active' : ''}`}
                    onClick={() => handleSelectRoom(room.name)}
                  >
                    <div className="room-item-info">
                      <Hash size={16} className="room-hash-icon" />
                      <span className="room-name-text">
                        {room.displayName || room.name}
                      </span>
                    </div>
                    {room.userCount > 0 && (
                      <span className="room-badge">
                        {room.userCount}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Current User Bottom Footer */}
        {user && (
          <div className="sidebar-user-footer">
            <div className="user-profile-summary">
              <Avatar
                name={user.username}
                color={user.avatarColor}
                size={34}
                showStatus={true}
                isOnline={true}
              />
              <div className="user-name-column">
                <div className="user-name-text">{user.username}</div>
                <div className="user-status-label">
                  <span style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--online)',
                    display: 'inline-block'
                  }} />
                  Online
                </div>
              </div>
            </div>

            <button
              className="signout-btn"
              onClick={logout}
              title="Leave / Sign Out"
              aria-label="Sign Out"
            >
              <LogOut size={16} />
            </button>
          </div>
        )}
      </aside>

      {/* Modal to Create New Room */}
      <CreateRoomModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </>
  );
};
