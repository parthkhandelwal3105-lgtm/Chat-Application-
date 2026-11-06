// client/src/components/ChatWindow.jsx
import React, { useEffect, useRef, useState } from 'react';
import { useChat } from '../context/SocketContext';
import { ArrowDown, Sparkles, Loader2, AlertCircle, X } from 'lucide-react';
import { Avatar } from './Avatar';
import { MessageInput } from './MessageInput';

// Helper to format ISO timestamp to readable 12h time (e.g., 2:30 PM)
const formatTime = (isoString) => {
  if (!isoString) return '';
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
};

export const ChatWindow = () => {
  const {
    messages,
    user,
    currentRoom,
    typingUsers,
    isLoadingHistory,
    errorToast,
    clearErrorToast
  } = useChat();

  const messagesEndRef = useRef(null);
  const containerRef = useRef(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  // Auto-scroll to bottom
  const scrollToBottom = (behavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  useEffect(() => {
    scrollToBottom('auto');
  }, [currentRoom]);

  useEffect(() => {
    if (!showScrollBottom) {
      scrollToBottom('smooth');
    }
  }, [messages, showScrollBottom]);

  const handleScroll = () => {
    if (!containerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 120;
    setShowScrollBottom(!isNearBottom);
  };

  // Filter typing users (exclude self)
  const activeTypers = typingUsers.filter((u) => u !== user?.username);

  // Format typing indicator text for single or multiple typers
  const getTypingText = () => {
    if (activeTypers.length === 0) return null;
    if (activeTypers.length === 1) {
      return `${activeTypers[0]} is typing...`;
    }
    if (activeTypers.length === 2) {
      return `${activeTypers[0]} and ${activeTypers[1]} are typing...`;
    }
    return `${activeTypers[0]}, ${activeTypers[1]}, and ${activeTypers.length - 2} others are typing...`;
  };

  return (
    <div className="chat-main">
      {/* Error Toast Notification */}
      {errorToast && (
        <div style={{
          position: 'absolute',
          top: '12px',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 50,
          background: 'rgba(239, 68, 68, 0.95)',
          color: '#ffffff',
          padding: '8px 16px',
          borderRadius: '8px',
          fontSize: '13px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
          maxWidth: '90%'
        }}>
          <AlertCircle size={16} />
          <span>{errorToast}</span>
          <button
            onClick={clearErrorToast}
            style={{ color: '#ffffff', opacity: 0.8, marginLeft: '8px', display: 'flex' }}
            aria-label="Dismiss error"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Scrollable Messages Area */}
      <div
        className="chat-messages-container"
        ref={containerRef}
        onScroll={handleScroll}
      >
        {isLoadingHistory ? (
          <div style={{
            margin: 'auto',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '12px',
            color: 'var(--text-muted)'
          }}>
            <Loader2 size={28} className="animate-spin" style={{ animation: 'spin 1s linear infinite' }} />
            <span style={{ fontSize: '13px' }}>Loading messages from Firestore...</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="empty-chat-state">
            <div className="empty-icon-circle">
              <Sparkles size={32} />
            </div>
            <h3 className="empty-title">Welcome to #{currentRoom}!</h3>
            <p className="empty-desc">
              This is the beginning of the #{currentRoom} channel. Be the first to start the conversation!
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            // System message (user joined/left/disconnected)
            if (msg.type === 'system') {
              return (
                <div key={msg.id} className="system-message-row">
                  <div className="system-message-pill">
                    <span>{msg.text}</span>
                    <span style={{ opacity: 0.6, fontSize: '10px' }}>
                      {formatTime(msg.timestamp)}
                    </span>
                  </div>
                </div>
              );
            }

            // Normal user message
            const isSentByMe =
              msg.sender === user?.username ||
              (msg.senderId && msg.senderId === user?.socketId);

            return (
              <div
                key={msg.id}
                className={`message-row ${isSentByMe ? 'sent' : 'received'}`}
              >
                {!isSentByMe && (
                  <Avatar
                    name={msg.sender}
                    color={msg.avatarColor}
                    size={32}
                  />
                )}

                <div className="message-content-wrapper">
                  <div className="message-meta">
                    {!isSentByMe && (
                      <span className="message-sender">{msg.sender}</span>
                    )}
                    <span className="message-time">{formatTime(msg.timestamp)}</span>
                  </div>

                  <div className="message-bubble">
                    {msg.text}
                  </div>
                </div>
              </div>
            );
          })
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Floating Scroll To Bottom Button */}
      {showScrollBottom && (
        <button
          className="scroll-bottom-btn"
          onClick={() => scrollToBottom('smooth')}
          title="Scroll to latest messages"
          aria-label="Scroll to bottom"
        >
          <ArrowDown size={18} />
        </button>
      )}

      {/* Typing Indicators Bar */}
      <div className="typing-bar">
        {activeTypers.length > 0 && (
          <>
            <div className="typing-dots">
              <span className="typing-dot" />
              <span className="typing-dot" />
              <span className="typing-dot" />
            </div>
            <span>{getTypingText()}</span>
          </>
        )}
      </div>

      {/* Bottom Message Input Bar */}
      <MessageInput />
    </div>
  );
};
