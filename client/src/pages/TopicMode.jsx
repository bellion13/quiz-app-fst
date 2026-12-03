import { useState, useEffect, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Clock, ChevronLeft, ChevronRight } from 'lucide-react';
import { fetchQuestions, fetchSettings, shuffleQuestions } from '../utils/api';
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
const REVIEW_PAGE_SIZE = 10;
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
  const [reviewPage, setReviewPage] = useState(1);
  const [timedOut, setTimedOut] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [timerConfig, setTimerConfig] = useState({
    mode: 'per_question',
    secondsPerQuestion: SECONDS_PER_QUESTION,
    fixedMinutes: 5,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const topicLabel = TOPIC_LABELS[topicName] || topicName;

  const computeInitialTime = (count, config) => {
    if (count === 0) return 0;
    if (config?.mode === 'fixed') {
      return Math.max(60, (config.fixedMinutes || 5) * 60);
    }
    const perQ = config?.secondsPerQuestion || SECONDS_PER_QUESTION;
    return Math.max(30, count * perQ);
  };

  const startSession = (list, config = timerConfig) => {
    const shuffled = shuffleQuestions(list).slice(0, MAX_QUESTIONS);
    setQuestions(shuffled);
    setCurrentIndex(0);
    setAnswers({});
    setSubmitted(false);
    setReviewPage(1);
    setTimedOut(false);
    setTimeLeft(computeInitialTime(shuffled.length, config));
  };

  const loadQuestions = async () => {
    try {
      setLoading(true);
      setError(null);
      const [data, remoteTimer] = await Promise.all([
        fetchQuestions(topicName),
        fetchSettings(),
      ]);
      const activeConfig = remoteTimer || timerConfig;
      if (remoteTimer) setTimerConfig(remoteTimer);
      startSession(data, activeConfig);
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

  const handleSubmit = useCallback(() => {
    setSubmitted(true);
  }, []);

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
    onSubmit: handleSubmit,
  });

  if (loading) return <Loading />;
  if (error) return <ErrorMessage message={error} onRetry={loadQuestions} />;
  if (questions.length === 0) return <EmptyState topic={topicLabel} />;

  if (submitted) {
    const score = getScore();
    const totalReviewPages = Math.max(1, Math.ceil(questions.length / REVIEW_PAGE_SIZE));
    const safeReviewPage = Math.min(reviewPage, totalReviewPages);
    const reviewStart = (safeReviewPage - 1) * REVIEW_PAGE_SIZE;
    const paginatedReview = questions.slice(reviewStart, reviewStart + REVIEW_PAGE_SIZE);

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
          {paginatedReview.map((q, idx) => {
            const realIndex = reviewStart + idx;
            const isCorrect = answers[realIndex] === q.answer;
            return (
              <div
                key={realIndex}
                className={`review-item ${isCorrect ? 'correct-review' : 'incorrect-review'}`}
              >
                <div className="review-question">
                  Câu {realIndex + 1}: <FormattedText text={q.question} />
                </div>
                <div className="review-answer">
                  {answers[realIndex] !== undefined ? (
                    <>
                      <div>Bạn chọn: {q.options[answers[realIndex]]}</div>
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

        <div className="pagination-bar" style={{ marginTop: '16px' }}>
          <span className="pagination-info">
            Hiển thị {reviewStart + 1}–{Math.min(reviewStart + REVIEW_PAGE_SIZE, questions.length)} / {questions.length} câu
          </span>
          <div className="pagination-controls">
            <button
              type="button"
              className="btn btn-outline btn-sm inline-icon"
              disabled={safeReviewPage <= 1}
              onClick={() => setReviewPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} /> Trước
            </button>
            <span className="pagination-page">
              Trang {safeReviewPage} / {totalReviewPages}
            </span>
            <button
              type="button"
              className="btn btn-outline btn-sm inline-icon"
              disabled={safeReviewPage >= totalReviewPages}
              onClick={() => setReviewPage((p) => Math.min(totalReviewPages, p + 1))}
            >
              Sau <ChevronRight size={14} />
            </button>
          </div>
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

      <div className="question-nav-pills" aria-label="Điều hướng nhanh câu hỏi">
        {questions.map((_, idx) => {
          const isCurrent = idx === currentIndex;
          const isAnswered = answers[idx] !== undefined;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              className={`nav-pill ${isCurrent ? 'active' : ''} ${isAnswered ? 'answered' : ''}`}
              title={`Câu ${idx + 1}${isAnswered ? ' (đã chọn)' : ''}`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      <div key={currentIndex} className="question-transition">
        <QuestionCard
          question={currentQuestion}
          questionNumber={currentIndex + 1}
          totalQuestions={questions.length}
          selectedOption={answers[currentIndex] ?? null}
          answered={false}
          onSelectOption={handleSelectOption}
          canSubmit={true}
        />
      </div>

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
          title="Phím tắt: Ctrl + Enter"
        >
          Nộp bài ({answeredCount}/{questions.length})
        </button>
      </div>
    </div>
  );
}

export default TopicMode;
