import React, { useEffect, useRef } from 'react';
import { GameButton } from './GameButton';
import { GameModal } from './GameModal';

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = true,
  onConfirm,
  onCancel,
}) => {
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelBtnRef.current?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => {
      window.removeEventListener('keydown', handleKey, true);
      previouslyFocused?.focus?.();
    };
  }, [onCancel]);

  return (
    <GameModal titleId="confirm-dialog-title" maxWidthClass="max-w-[310px]" zIndexClass="z-40">
      <div className="flex flex-col gap-1.5">
        <h2
          id="confirm-dialog-title"
          className="text-2xl font-extrabold uppercase tracking-[0.03em] text-[#fff0d6]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {title}
        </h2>
        <p className="text-sm text-[#fff0d6]/78 leading-relaxed">{message}</p>
      </div>

      <div className="w-full grid grid-cols-2 gap-2.5 pt-1">
        <GameButton
          ref={cancelBtnRef}
          data-dialog-cancel="true"
          variant="secondary"
          size="sm"
          fullWidth
          onClick={onCancel}
        >
          {cancelLabel}
        </GameButton>
        <GameButton
          variant={destructive ? 'danger' : 'primary'}
          size="sm"
          fullWidth
          onClick={onConfirm}
        >
          {confirmLabel}
        </GameButton>
      </div>
    </GameModal>
  );
};
