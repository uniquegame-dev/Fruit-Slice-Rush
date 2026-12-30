import React from 'react';

interface GamePanelProps {
  children: React.ReactNode;
  className?: string;
}

export const GamePanel: React.FC<GamePanelProps> = ({ children, className = '' }) => (
  <div className={`tropical-panel rounded-[20px] p-5 ${className}`}>{children}</div>
);
