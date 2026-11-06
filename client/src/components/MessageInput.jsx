// client/src/components/MessageInput.jsx
import React, { useState, useRef, useEffect } from 'react';
import { useChat } from '../context/SocketContext';
import { Send, Smile } from 'lucide-react';

const QUICK_EMOJIS = ['😊', '👍', '❤️', '🔥', '🎉', '🚀', '💡', '👏', '😂', '🙌'];

export const MessageInput = () => {
  const { sendMessage, setTyping, currentRoom } = useChat();
  const [text, setText] = useState('');
  const [showEmojiBar, setShowEmojiBar] = useState(false);
  const [sending, setSending] = useState(false);
  const typingTimeoutRef = useRef(null);
  const textareaRef = useRef(null);

  // Auto-focus input when changing rooms
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [currentRoom]);

  const handleTextChange = (e) => {
    const val = e.target.value;
    setText(val);

    // Typing indicator throttle
    setTyping(true);
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      setTyping(false);
    }, 2000);
  };

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setSending(true);
    try {
      await sendMessage(trimmed);
      setText('');
      setTyping(false);
      setShowEmojiBar(false);
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    } catch (err) {
      console.error('Failed to send:', err);
    } finally {
      setSending(false);
      if (textareaRef.current) {
        textareaRef.current.focus();
      }
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const addEmoji = (emoji) => {
    setText((prev) => prev + emoji);
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  return (
    <div className="chat-input-area">
      {/* Quick Emoji Bar */}
      {showEmojiBar && (
        <div className="emoji-quick-bar">
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="emoji-btn"
              onClick={() => addEmoji(emoji)}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      <div className="chat-input-wrapper">
        <button
          type="button"
          className="input-action-btn"
          onClick={() => setShowEmojiBar(!showEmojiBar)}
          disabled={!currentRoom}
          title="Add Emoji"
          aria-label="Add Emoji"
        >
          <Smile size={20} />
        </button>

        <textarea
          ref={textareaRef}
          className="chat-textarea"
          rows={1}
          placeholder={currentRoom ? `Message #${currentRoom}... (Enter to send)` : 'Select or join a room to message...'}
          value={text}
          onChange={handleTextChange}
          onKeyDown={handleKeyDown}
          maxLength={1000}
          disabled={!currentRoom}
        />

        <button
          type="button"
          className="send-button"
          onClick={handleSend}
          disabled={!currentRoom || !text.trim() || sending}
          title="Send message"
          aria-label="Send message"
        >
          <Send size={16} />
        </button>
      </div>
    </div>
  );
};
