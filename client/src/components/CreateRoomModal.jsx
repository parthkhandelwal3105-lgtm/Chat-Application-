// client/src/components/CreateRoomModal.jsx
import React, { useState } from 'react';
import { useChat } from '../context/SocketContext';
import { Hash, X, Plus } from 'lucide-react';

export const CreateRoomModal = ({ isOpen, onClose }) => {
  const { createRoom } = useChat();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanName = name.trim();

    if (!cleanName) {
      setError('Please provide a room name');
      return;
    }

    if (cleanName.length < 2) {
      setError('Room name must be at least 2 characters');
      return;
    }

    setError('');
    setLoading(true);

    try {
      await createRoom(cleanName, description);
      setName('');
      setDescription('');
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to create room');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'var(--primary-light)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--primary)'
            }}>
              <Hash size={18} />
            </div>
            <h3 className="modal-title">Create New Room</h3>
          </div>
          <button className="close-modal-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <div>
            <label className="input-label" htmlFor="room-name">Room Name</label>
            <div className="input-group" style={{ marginTop: '6px' }}>
              <Hash className="input-icon" size={16} />
              <input
                id="room-name"
                type="text"
                className="text-field"
                placeholder="e.g. dev-discussions, movies, design"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError('');
                }}
                maxLength={30}
                autoFocus
                disabled={loading}
              />
            </div>
          </div>

          <div>
            <label className="input-label" htmlFor="room-desc">Description / Topic (Optional)</label>
            <input
              id="room-desc"
              type="text"
              className="text-field"
              style={{ paddingLeft: '14px', marginTop: '6px' }}
              placeholder="What is this room about?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={120}
              disabled={loading}
            />
          </div>

          {error && (
            <div style={{ color: 'var(--danger)', fontSize: '12.5px' }}>
              {error}
            </div>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              style={{ width: 'auto' }}
              disabled={loading || !name.trim()}
            >
              <Plus size={16} />
              <span>{loading ? 'Creating...' : 'Create Room'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
