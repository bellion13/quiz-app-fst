import { useEffect } from 'react';

/**
 * Hook hỗ trợ phím tắt làm quiz:
 * - Phím 1..4: chọn đáp án tương ứng
 * - Enter / ArrowRight: câu tiếp theo
 * - ArrowLeft: câu trước
 * - Ctrl + Enter (hoặc Cmd + Enter): nộp bài
 */
export function useQuizKeyboard({
  enabled = true,
  optionsCount = 0,
  onSelect,
  onNext,
  onPrev,
  onSubmit,
}) {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const isEnter = e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter';

      if ((e.ctrlKey || e.metaKey) && isEnter) {
        if (onSubmit) {
          e.preventDefault();
          e.stopPropagation();
          onSubmit();
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key >= '1' && e.key <= '4') {
        const index = parseInt(e.key, 10) - 1;
        if (index < optionsCount && onSelect) {
          e.preventDefault();
          onSelect(index);
        }
        return;
      }

      if (isEnter || e.key === 'ArrowRight') {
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

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [enabled, optionsCount, onSelect, onNext, onPrev, onSubmit]);
}
