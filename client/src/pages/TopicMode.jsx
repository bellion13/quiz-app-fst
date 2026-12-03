import { useState, useEffect, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { fetchQuestions, shuffleQuestions } from '../utils/api';
import { useQuizKeyboard } from '../hooks/useQuizKeyboard';
import QuestionCard from '../components/QuestionCard';
import ScoreCard from '../components/ScoreCard';
import Loading from '../components/Loading';
import ErrorMessage from '../components/ErrorMessage';
import EmptyState from '../components/EmptyState';
import FormattedText from '../components/FormattedText';

const TOPIC_LABELS = {
  html: 'HTML',
  css: 'CSS',
  js: 'JavaScript',
  react: 'React',
};

const MAX_QUESTIONS = 10;
const SECONDS_PER_QUESTION = 30;

function formatTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function TopicMode() {
  const { topicName } = useParams();
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({}); // { questionIndex: selectedOption }
  const [submitted, setSubmitted] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const topicLabel = TOPIC_LABELS[topicName] || topicName;

  const startSession = (list) => {
    const shuffled = shuffleQuestions(list).slice(0, MAX_QUESTIONS);
    setQuestions(shuffled);
    setCurrentIndex(0);
    setAnswers({});
    setSubmitted(false);
    setTimedOut(false);
    setTimeLeft(shuffled.length > 0 ? Math.max(60, shuffled.length * SECONDS_PER_QUESTION) : 0);
  };

  const loadQuestions = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchQuestions(topicName);
      startSession(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuestions();
  }, [topicName]);

  // Đồng hồ đếm ngược: tự nộp bài khi hết giờ
  useEffect(() => {
    if (loading || submitted || questions.length === 0) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setTimedOut(true);
          setSubmitted(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [loading, submitted, questions.length]);

  const handleSelectOption = useCallback((optionIndex) => {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [currentIndex]: optionIndex }));
  }, [submitted, currentIndex]);

  const handleNext = useCallback(() => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    }
  }, [currentIndex, questions.length]);

  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  }, [currentIndex]);

  const handleSubmit = () => {
    setSubmitted(true);
  };

  const wrongQuestions = questions.filter((q, i) => answers[i] !== q.answer);

  const handleRetryWrong = () => {
    if (wrongQuestions.length === 0) return;
    startSession(wrongQuestions);
  };

  const getScore = () => {
    let correct = 0;
    questions.forEach((q, i) => {
      if (answers[i] === q.answer) correct++;
    });
    return correct;
  };

  const currentQuestion = questions[currentIndex];

  useQuizKeyboard({
    enabled: !loading && !error && !submitted && questions.length > 0,
    optionsCount: currentQuestion?.options?.length || 0,
    onSelect: handleSelectOption,
    onNext: currentIndex < questions.length - 1 ? handleNext : undefined,
    onPrev: currentIndex > 0 ? handlePrev : undefined,
  });

  if (loading) return <Loading />;
  if (error) return <ErrorMessage message={error} onRetry={loadQuestions} />;
  if (questions.length === 0) return <EmptyState topic={topicLabel} />;

  if (submitted) {
    const score = getScore();

    return (
      <div>
        <Link to="/topic" className="back-link">← Chọn chủ đề khác</Link>

        {timedOut && (
          <div className="notification-bar error">
            <span>Hết thời gian làm bài — hệ thống đã tự động nộp bài của bạn.</span>
          </div>
        )}

        <ScoreCard
          score={score}
          total={questions.length}
          topic={topicLabel}
          wrongCount={wrongQuestions.length}
          onRetryWrong={handleRetryWrong}
          onRestart={loadQuestions}
        />

        <h3 style={{ marginTop: '24px', marginBottom: '16px' }}>Xem lại bài làm</h3>
        <div className="review-list">
          {questions.map((q, i) => {
            const isCorrect = answers[i] === q.answer;
            return (
              <div
                key={i}
                className={`review-item ${isCorrect ? 'correct-review' : 'incorrect-review'}`}
              >
                <div className="review-question">
                  Câu {i + 1}: <FormattedText text={q.question} />
                </div>
                <div className="review-answer">
                  {answers[i] !== undefined ? (
                    <>
                      <div>Bạn chọn: {q.options[answers[i]]}</div>
                      {!isCorrect && (
                        <div style={{ color: 'var(--correct-text)', marginTop: '4px', fontWeight: 600 }}>
                          Đáp án đúng: {q.options[q.answer]}
                        </div>
                      )}
                    </>
                  ) : (
                    <div style={{ color: '#e67e22' }}>Chưa trả lời</div>
                  )}
                  {q.explanation && (
                    <div className="explanation" style={{ marginTop: '8px' }}>
                      <FormattedText text={q.explanation} />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;
  const isLowTime = timeLeft <= 30;

  return (
    <div>
      <Link to="/topic" className="back-link">← Chọn chủ đề khác</Link>

      <div className="topic-header-bar">
        <h2>Chủ đề: {topicLabel}</h2>
        <div className={`timer-badge inline-icon ${isLowTime ? 'timer-warning' : ''}`}>
          <Clock size={16} />
          <span>{formatTime(timeLeft)}</span>
        </div>
      </div>

      <div className="progress-bar">
        <div
          className="progress-fill"
          style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
        />
      </div>

      <QuestionCard
        question={currentQuestion}
        questionNumber={currentIndex + 1}
        totalQuestions={questions.length}
        selectedOption={answers[currentIndex] ?? null}
        answered={false}
        onSelectOption={handleSelectOption}
      />

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        {currentIndex > 0 && (
          <button className="btn btn-outline" onClick={handlePrev}>
            ← Câu trước
          </button>
        )}
        {currentIndex < questions.length - 1 && (
          <button className="btn btn-primary" onClick={handleNext}>
            Câu tiếp theo →
          </button>
        )}
        <button
          className="btn btn-secondary"
          onClick={handleSubmit}
          style={{ marginLeft: 'auto' }}
        >
          Nộp bài ({answeredCount}/{questions.length})
        </button>
      </div>
    </div>
  );
}

export default TopicMode;
