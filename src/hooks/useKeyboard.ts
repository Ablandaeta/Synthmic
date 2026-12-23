// src/hooks/useComputerKeyboard.ts
import { useEffect } from 'react';

export function useKeyboard(
  onKeyPress: (key: string) => void, 
  onKeyRelease: (key: string) => void
) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignorar si el usuario está escribiendo en áreas de texto o inputs genéricos
      const target = e.target as HTMLElement;
      if (
        target instanceof HTMLTextAreaElement || 
        target.isContentEditable ||
        (target instanceof HTMLInputElement && target.type !== 'range')
      ) {
        return;
      }

      if (e.repeat) return;
      // Ctrl+S o Cmd+A son atajos del navegador, no notas
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      
      onKeyPress(e.key.toLowerCase());
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      onKeyRelease(e.key.toLowerCase());
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [onKeyPress, onKeyRelease]);
}