import { Lightbulb, Keyboard } from 'lucide-react';
import FormattedText from './FormattedText';

const DIFFICULTY_LABELS = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
};

function QuestionCard({
  question,
  questionNumber,
  totalQuestions,
  selectedOption,
  answered,
  onSelectOption,
  canSubmit = false,
}) {
  const diff = question.difficulty || 'medium';

  return (
    <div className="question-card">
      <div className="question-card-meta">
        <div className="question-counter">
          Câu {questionNumber} / {totalQuestions}
        </div>
        <span className={`badge badge-diff-${diff}`}>
          {DIFFICULTY_LABELS[diff] || diff}
        </span>
      </div>
      <div className="question-text">
        <FormattedText text={question.question} />
      </div>

      <ul className="options-list">
        {question.options.map((option, index) => {
          let className = 'option-btn';

          if (answered) {
            if (index === question.answer) {
              className += ' correct';
            } else if (index === selectedOption) {
              className += ' incorrect';
            }
          } else if (index === selectedOption) {
            className += ' selected';
          }

          return (
            <li key={index}>
              <button
                className={className}
                onClick={() => onSelectOption(index)}
                disabled={answered}
              >
                <span className="option-key">{index + 1}</span>
                <span className="option-label">{option}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {answered && question.explanation && (
        <div className="explanation inline-icon-start">
          <Lightbulb size={18} style={{ flexShrink: 0, marginTop: '2px', color: '#d97706' }} />
          <div>
            <FormattedText text={question.explanation} />
          </div>
        </div>
      )}

      <div className="keyboard-hint inline-icon">
        <Keyboard size={14} />
        <span>
          Phím tắt: <strong>1–{question.options.length}</strong> chọn đáp án · <strong>Enter / →</strong> câu tiếp
          {canSubmit && (
            <>
              {' '}· <strong>Ctrl+Enter</strong> nộp bài
            </>
          )}
        </span>
      </div>
    </div>
  );
}

export default QuestionCard;
