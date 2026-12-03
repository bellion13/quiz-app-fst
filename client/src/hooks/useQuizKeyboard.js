import { useEffect } from 'react';

/**
 * Hook hỗ trợ phím tắt làm quiz:
 * - Phím 1..9: chọn đáp án tương ứng
 * - Enter / ArrowRight: câu tiếp theo
 * - ArrowLeft: câu trước
 */
export function useQuizKeyboard({
  enabled = true,
  optionsCount = 0,
  onSelect,
  onNext,
  onPrev,
}) {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key >= '1' && e.key <= '9') {
        const index = parseInt(e.key, 10) - 1;
        if (index < optionsCount && onSelect) {
          e.preventDefault();
          onSelect(index);
        }
        return;
      }

      if (e.key === 'Enter' || e.key === 'ArrowRight') {
        if (onNext) {
          e.preventDefault();
          onNext();
        }
        return;
      }

      if (e.key === 'ArrowLeft') {
        if (onPrev) {
          e.preventDefault();
          onPrev();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, optionsCount, onSelect, onNext, onPrev]);
}
