// client/src/components/Avatar.jsx
import React from 'react';

export const Avatar = ({ name = '', color, size = 36, showStatus = false, isOnline = true }) => {
  const initial = (name || '?').trim().charAt(0).toUpperCase();

  // Fallback color generator
  const getFallbackColor = (str) => {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const colors = ['#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316', '#10b981', '#06b6d4', '#3b82f6'];
    return colors[Math.abs(hash) % colors.length];
  };

  const bgColor = color || getFallbackColor(name);

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        minWidth: `${size}px`,
        backgroundColor: bgColor,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#ffffff',
        fontWeight: '700',
        fontSize: `${Math.max(12, Math.floor(size * 0.42))}px`,
        position: 'relative',
        boxShadow: '0 2px 6px rgba(0,0,0,0.25)',
        userSelect: 'none'
      }}
    >
      {initial}
      {showStatus && (
        <span
          style={{
            position: 'absolute',
            bottom: '0px',
            right: '0px',
            width: `${Math.max(8, Math.floor(size * 0.28))}px`,
            height: `${Math.max(8, Math.floor(size * 0.28))}px`,
            borderRadius: '50%',
            backgroundColor: isOnline ? '#10b981' : '#64748b',
            border: '2px solid #111827'
          }}
        />
      )}
    </div>
  );
};
