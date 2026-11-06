// client/src/components/OnlineUsers.jsx
import React from 'react';
import { useChat } from '../context/SocketContext';
import { Users, X } from 'lucide-react';
import { Avatar } from './Avatar';

export const OnlineUsers = ({ isOpen, onCloseMobile }) => {
  const { roomUsers, user, currentRoom } = useChat();

  return (
    <aside className={`online-users-drawer ${isOpen ? 'open' : ''}`}>
      <div className="users-header">
        <div className="users-title">
          <Users size={16} color="var(--primary)" />
          <span>Members</span>
          <span className="users-count-tag">{roomUsers.length}</span>
        </div>
        {onCloseMobile && (
          <button
            className="close-modal-btn"
            onClick={onCloseMobile}
            aria-label="Close members panel"
          >
            <X size={16} />
          </button>
        )}
      </div>

      <div className="users-list">
        {!currentRoom ? (
          <div style={{
            padding: '24px 12px',
            textAlign: 'center',
            color: 'var(--text-dim)',
            fontSize: '13px'
          }}>
            Join a room to see online members
          </div>
        ) : roomUsers.length === 0 ? (
          <div style={{
            padding: '24px 12px',
            textAlign: 'center',
            color: 'var(--text-dim)',
            fontSize: '13px'
          }}>
            No other active members in this room
          </div>
        ) : (
          roomUsers.map((member) => {
            const isMe = member.username === user?.username;
            return (
              <div key={member.socketId || member.username} className="user-list-item">
                <Avatar
                  name={member.username}
                  color={member.avatarColor}
                  size={32}
                  showStatus={true}
                  isOnline={true}
                />
                <span className="user-item-name">{member.username}</span>
                {isMe && <span className="you-pill">YOU</span>}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
