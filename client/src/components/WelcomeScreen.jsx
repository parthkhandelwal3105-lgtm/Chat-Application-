// client/src/components/WelcomeScreen.jsx
import React, { useState } from 'react';
import { useChat } from '../context/SocketContext';
import { MessageSquare, User, ArrowRight, Zap, Shield, Globe } from 'lucide-react';
import { Avatar } from './Avatar';

export const WelcomeScreen = () => {
  const { login, isConnected, connectionError } = useChat();
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = username.trim();

    if (!trimmed) {
      setError('Please choose a username to continue');
      return;
    }

    if (trimmed.length < 2) {
      setError('Username must be at least 2 characters');
      return;
    }

    if (trimmed.length > 20) {
      setError('Username must be 20 characters or less');
      return;
    }

    setError('');
    setLoading(true);

    try {
      await login(trimmed);
    } catch (err) {
      setError(err.message || 'Unable to join chat. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="welcome-overlay">
      <div className="welcome-card">
        <div className="brand-icon-wrapper">
          <MessageSquare size={32} color="#ffffff" />
        </div>

        <h1 className="welcome-title">Welcome to PulseChat</h1>
        <p className="welcome-subtitle">
          Connect with team members and friends in real-time rooms. Fast, lightweight, and modern.
        </p>

        {connectionError && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#f87171',
            padding: '10px 14px',
            borderRadius: '8px',
            fontSize: '13px',
            marginBottom: '18px',
            textAlign: 'center'
          }}>
            {connectionError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="welcome-form">
          <div>
            <label className="input-label" htmlFor="username">
              <span>Choose your display name</span>
              {username.trim() && (
                <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
                  {username.trim().length}/20
                </span>
              )}
            </label>
            <div className="input-group" style={{ marginTop: '6px' }}>
              <User className="input-icon" size={18} />
              <input
                id="username"
                type="text"
                className="text-field"
                placeholder="e.g. Alex, Sarah, DevNinja"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError('');
                }}
                maxLength={20}
                autoFocus
                disabled={loading}
              />
            </div>
          </div>

          {username.trim().length >= 2 && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '10px 14px',
              background: 'rgba(255, 255, 255, 0.03)',
              borderRadius: '8px',
              border: '1px solid var(--border-light)'
            }}>
              <Avatar name={username.trim()} size={36} />
              <div style={{ fontSize: '13px', textAlign: 'left' }}>
                <div style={{ fontWeight: '600', color: 'var(--text-main)' }}>{username.trim()}</div>
                <div style={{ fontSize: '11px', color: 'var(--online)' }}>Ready to join as you</div>
              </div>
            </div>
          )}

          {error && (
            <div style={{ color: 'var(--danger)', fontSize: '12.5px', marginTop: '-6px' }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn-primary"
            disabled={loading || !username.trim()}
          >
            {loading ? (
              <span>Connecting...</span>
            ) : (
              <>
                <span>Enter Chat</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <div className="welcome-features">
          <div className="feature-item">
            <Zap size={14} color="#6366f1" />
            <span>Instant Socket.IO</span>
          </div>
          <div className="feature-item">
            <Globe size={14} color="#10b981" />
            <span>Isolated Rooms</span>
          </div>
          <div className="feature-item">
            <Shield size={14} color="#8b5cf6" />
            <span>Live Presence</span>
          </div>
        </div>
      </div>
    </div>
  );
};
