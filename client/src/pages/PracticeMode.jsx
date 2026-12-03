import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { fetchQuestions, shuffleQuestions } from '../utils/api';
import { useQuizKeyboard } from '../hooks/useQuizKeyboard';
import QuestionCard from '../components/QuestionCard';
import ScoreCard from '../components/ScoreCard';
import Loading from '../components/Loading';
import ErrorMessage from '../components/ErrorMessage';
import EmptyState from '../components/EmptyState';

function PracticeMode() {
  const [questions, setQuestions] = useState([]);
  const [wrongQuestions, setWrongQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isFinished, setIsFinished] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const startSession = (list) => {
    setQuestions(shuffleQuestions(list));
    setWrongQuestions([]);
    setCurrentIndex(0);
    setScore(0);
    setAnswered(false);
    setSelectedOption(null);
    setIsFinished(false);
  };

  const loadQuestions = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchQuestions();
      startSession(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuestions();
  }, []);

  const handleSelectOption = useCallback((optionIndex) => {
    if (answered) return;
    const currentQ = questions[currentIndex];
    if (!currentQ) return;

    setSelectedOption(optionIndex);
    setAnswered(true);

    if (optionIndex === currentQ.answer) {
      setScore((prev) => prev + 1);
    } else {
      setWrongQuestions((prev) => [...prev, currentQ]);
    }
  }, [answered, questions, currentIndex]);

  const handleNext = useCallback(() => {
    if (!answered) return;
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setAnswered(false);
      setSelectedOption(null);
    } else {
      setIsFinished(true);
    }
  }, [answered, currentIndex, questions.length]);

  const handleRetryWrong = () => {
    if (wrongQuestions.length === 0) return;
    startSession(wrongQuestions);
  };

  const currentQuestion = questions[currentIndex];

  useQuizKeyboard({
    enabled: !loading && !error && !isFinished && questions.length > 0,
    optionsCount: currentQuestion?.options?.length || 0,
    onSelect: answered ? undefined : handleSelectOption,
    onNext: answered ? handleNext : undefined,
  });

  if (loading) return <Loading />;
  if (error) return <ErrorMessage message={error} onRetry={loadQuestions} />;
  if (questions.length === 0) return <EmptyState />;

  if (isFinished) {
    return (
      <ScoreCard
        score={score}
        total={questions.length}
        wrongCount={wrongQuestions.length}
        onRetryWrong={handleRetryWrong}
        onRestart={loadQuestions}
      />
    );
  }

  return (
    <div>
      <Link to="/" className="back-link">← Về trang chủ</Link>

      <div className="progress-bar">
        <div
          className="progress-fill"
          style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
        />
      </div>

      <div key={currentIndex} className="question-transition">
        <QuestionCard
          question={currentQuestion}
          questionNumber={currentIndex + 1}
          totalQuestions={questions.length}
          selectedOption={selectedOption}
          answered={answered}
          onSelectOption={handleSelectOption}
        />
      </div>

      {answered && (
        <button className="btn btn-primary" onClick={handleNext}>
          {currentIndex < questions.length - 1 ? 'Câu tiếp theo →' : 'Xem kết quả'}
        </button>
      )}
    </div>
  );
}

export default PracticeMode;
