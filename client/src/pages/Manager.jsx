import { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Settings,
  Home as HomeIcon,
  Plus,
  Upload,
  Download,
  Pencil,
  Trash2,
  X,
  Lightbulb,
  CheckCircle2,
  LogOut,
  AlertTriangle,
  Search,
  Clock,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import {
  fetchQuestions,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  importQuestions,
  exportQuestions,
  fetchSettings,
  updateSettings,
  fetchAIModels,
  generateAIQuestions,
  getToken,
  removeToken,
  verifyToken,
} from '../utils/api';
import Loading from '../components/Loading';
import FormattedText from '../components/FormattedText';

const TOPICS = [
  { value: 'all', label: 'Tất cả chủ đề' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'js', label: 'JavaScript' },
  { value: 'react', label: 'React' },
];

const DIFFICULTIES = [
  { value: 'all', label: 'Tất cả độ khó' },
  { value: 'easy', label: 'Dễ' },
  { value: 'medium', label: 'Trung bình' },
  { value: 'hard', label: 'Khó' },
];

const DIFFICULTY_LABELS = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
};

const AI_MODELS = [
  { value: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite (Nhanh, nhẹ)' },
  { value: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash (Cân bằng)' },
  { value: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro (Chuyên sâu)' },
  { value: 'gemini-flash-latest', label: 'Gemini Flash Latest' },
  { value: 'gemini-pro-latest', label: 'Gemini Pro Latest' },
];

const PAGE_SIZE = 10;

function Manager() {
  const navigate = useNavigate();
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTopic, setSelectedTopic] = useState('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [notification, setNotification] = useState(null);

  // Form Modal State (Thêm / Sửa)
  const [showModal, setShowModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [formData, setFormData] = useState({
    topic: 'html',
    difficulty: 'medium',
    question: '',
    options: ['', '', '', ''],
    answer: 0,
    explanation: '',
  });
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Delete Confirm Modal State
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Import Modal State
  const [showImportModal, setShowImportModal] = useState(false);
  const [importMode, setImportMode] = useState('merge');
  const [importFile, setImportFile] = useState(null);
  const [importData, setImportData] = useState(null);
  const [importError, setImportError] = useState(null);
  const [importLoading, setImportLoading] = useState(false);
  const [showReplaceConfirmModal, setShowReplaceConfirmModal] = useState(false);

  // Timer Settings Modal State
  const [showTimerModal, setShowTimerModal] = useState(false);
  const [timerForm, setTimerForm] = useState({
    mode: 'per_question',
    secondsPerQuestion: 30,
    fixedMinutes: 5,
  });
  const [timerError, setTimerError] = useState(null);
  const [timerSaving, setTimerSaving] = useState(false);

  // AI Generator Modal State
  const [showAIModal, setShowAIModal] = useState(false);
  const [aiStep, setAiStep] = useState('prompt'); // 'prompt' | 'preview'
  const [aiForm, setAiForm] = useState({
    topic: 'react',
    difficulty: 'medium',
    count: 5,
    model: 'gemini-3.5-flash-lite',
    prompt: '',
  });
  const [aiQuestions, setAiQuestions] = useState([]);
  const [aiSelected, setAiSelected] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSaving, setAiSaving] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [aiModels, setAiModels] = useState(AI_MODELS);
  const [showAIReplaceConfirmModal, setShowAIReplaceConfirmModal] = useState(false);

  // Kiểm tra token khi mount
  useEffect(() => {
    let cancelled = false;
    async function checkAuth() {
      if (!getToken()) {
        navigate('/login');
        return;
      }
      const isValid = await verifyToken();
      if (!cancelled && !isValid) {
        navigate('/login?expired=1');
      }
    }
    checkAuth();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [data, remoteTimer] = await Promise.all([
        fetchQuestions(),
        fetchSettings(),
      ]);
      setQuestions(data);
      if (remoteTimer) setTimerForm(remoteTimer);
    } catch (err) {
      setNotification({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleLogout = () => {
    removeToken();
    navigate('/login');
  };

  // Mở modal thêm mới
  const handleOpenAdd = () => {
    setEditingQuestion(null);
    setFormData({
      topic: 'html',
      difficulty: 'medium',
      question: '',
      options: ['', '', '', ''],
      answer: 0,
      explanation: '',
    });
    setFormError(null);
    setShowModal(true);
  };

  // Mở modal sửa câu hỏi
  const handleOpenEdit = (q) => {
    setEditingQuestion(q);
    setFormData({
      topic: q.topic,
      difficulty: q.difficulty || 'medium',
      question: q.question,
      options: [...q.options],
      answer: q.answer,
      explanation: q.explanation || '',
    });
    setFormError(null);
    setShowModal(true);
  };

  const handleOptionChange = (index, value) => {
    const updated = [...formData.options];
    updated[index] = value;
    setFormData({ ...formData, options: updated });
  };

  const handleAddOption = () => {
    setFormData({ ...formData, options: [...formData.options, ''] });
  };

  const handleRemoveOption = (index) => {
    if (formData.options.length <= 2) {
      setFormError('Câu hỏi phải có ít nhất 2 đáp án lựa chọn.');
      return;
    }
    const updated = formData.options.filter((_, i) => i !== index);
    let newAnswer = formData.answer;
    if (newAnswer >= updated.length) newAnswer = 0;
    setFormData({ ...formData, options: updated, answer: newAnswer });
  };

  // Lưu câu hỏi (Thêm hoặc Sửa)
  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    setFormError(null);

    if (!formData.question.trim()) {
      setFormError('Vui lòng nhập nội dung câu hỏi.');
      return;
    }

    const filteredOptions = formData.options.map((o) => o.trim());
    if (filteredOptions.some((o) => !o)) {
      setFormError('Tất cả các lựa chọn đáp án không được để trống.');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        ...formData,
        question: formData.question.trim(),
        options: filteredOptions,
      };

      if (editingQuestion) {
        await updateQuestion(editingQuestion.id, payload);
        setNotification({ type: 'success', message: 'Cập nhật câu hỏi thành công!' });
      } else {
        await createQuestion(payload);
        setNotification({ type: 'success', message: 'Thêm câu hỏi mới thành công!' });
      }

      setShowModal(false);
      await loadData();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Xoá câu hỏi qua modal xác nhận
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    try {
      setDeleting(true);
      await deleteQuestion(deleteTarget.id);
      setNotification({ type: 'success', message: 'Đã xoá câu hỏi thành công.' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setNotification({ type: 'error', message: err.message });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  // Export JSON
  const handleExport = async () => {
    try {
      const data = await exportQuestions();
      const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(data, null, 2))}`;
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', jsonString);
      downloadAnchor.setAttribute('download', `quiz_questions_backup_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      setNotification({ type: 'success', message: 'Đã xuất file JSON thành công!' });
    } catch (err) {
      setNotification({ type: 'error', message: err.message });
    }
  };

  // Xử lý chọn file JSON import
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    setImportError(null);
    if (!file) {
      setImportFile(null);
      setImportData(null);
      return;
    }

    setImportFile(file);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        if (!Array.isArray(parsed)) {
          setImportError('File JSON phải chứa một mảng danh sách câu hỏi [...]');
          setImportData(null);
          return;
        }
        setImportData(parsed);
      } catch (err) {
        setImportError('File không phải định dạng JSON hợp lệ: ' + err.message);
        setImportData(null);
      }
    };
    reader.readAsText(file);
  };

  const runImport = async () => {
    try {
      setImportLoading(true);
      setImportError(null);
      const res = await importQuestions(importMode, importData);
      setNotification({ type: 'success', message: res.message });
      setShowReplaceConfirmModal(false);
      setShowImportModal(false);
      setImportFile(null);
      setImportData(null);
      await loadData();
    } catch (err) {
      setShowReplaceConfirmModal(false);
      setImportError(err.message);
    } finally {
      setImportLoading(false);
    }
  };

  const handleExecuteImport = async () => {
    if (!importData || importData.length === 0) {
      setImportError('Vui lòng chọn file JSON hợp lệ có dữ liệu.');
      return;
    }

    if (importMode === 'replace') {
      setShowReplaceConfirmModal(true);
      return;
    }

    await runImport();
  };

  // Lưu cấu hình thời gian
  const handleSaveTimerSettings = async (e) => {
    e.preventDefault();
    setTimerError(null);

    const payload = {
      mode: timerForm.mode,
      secondsPerQuestion: Number(timerForm.secondsPerQuestion),
      fixedMinutes: Number(timerForm.fixedMinutes),
    };

    try {
      setTimerSaving(true);
      const res = await updateSettings(payload);
      setTimerForm(res.quiz_timer);
      setNotification({ type: 'success', message: res.message });
      setShowTimerModal(false);
    } catch (err) {
      setTimerError(err.message);
    } finally {
      setTimerSaving(false);
    }
  };

  // Mở modal AI và tải danh sách model mới nhất
  const handleOpenAIModal = async () => {
    setAiStep('prompt');
    setAiError(null);
    setAiQuestions([]);
    setAiSelected([]);
    setShowAIModal(true);

    try {
      const models = await fetchAIModels();
      if (models.length > 0) {
        setAiModels(models);
        setAiForm((prev) => ({
          ...prev,
          model: models.some((m) => m.value === prev.model) ? prev.model : models[0].value,
        }));
      }
    } catch {
      // Giữ danh sách fallback nếu không tải được
    }
  };

  // Gọi AI tạo câu hỏi
  const handleGenerateAI = async (e) => {
    e.preventDefault();
    setAiError(null);

    try {
      setAiLoading(true);
      const res = await generateAIQuestions({
        topic: aiForm.topic,
        difficulty: aiForm.difficulty,
        count: Number(aiForm.count),
        model: aiForm.model,
        prompt: aiForm.prompt.trim(),
      });
      setAiQuestions(res.questions);
      setAiSelected(res.questions.map(() => true));
      setAiStep('preview');
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  // Thực thi lưu câu AI vào DB (merge hoặc replace)
  const runSaveAIQuestions = async (mode) => {
    const chosen = aiQuestions.filter((_, idx) => aiSelected[idx]);
    if (chosen.length === 0) {
      setAiError('Vui lòng chọn ít nhất 1 câu hỏi để lưu.');
      return;
    }

    try {
      setAiSaving(true);
      setAiError(null);
      const res = await importQuestions(mode, chosen, mode === 'replace' ? aiForm.topic : null);
      setNotification({ type: 'success', message: res.message });
      setShowAIReplaceConfirmModal(false);
      setShowAIModal(false);
      await loadData();
    } catch (err) {
      setShowAIReplaceConfirmModal(false);
      setAiError(err.message);
    } finally {
      setAiSaving(false);
    }
  };

  // Lưu hoặc Ghi đè các câu AI đã chọn
  const handleSaveAIQuestions = async (mode = 'merge') => {
    const chosen = aiQuestions.filter((_, idx) => aiSelected[idx]);
    if (chosen.length === 0) {
      setAiError('Vui lòng chọn ít nhất 1 câu hỏi để lưu.');
      return;
    }

    if (mode === 'replace') {
      setShowAIReplaceConfirmModal(true);
      return;
    }

    await runSaveAIQuestions('merge');
  };

  // Lọc câu hỏi theo topic, độ khó và từ khoá tìm kiếm
  const filteredQuestions = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return questions.filter((q) => {
      if (selectedTopic !== 'all' && q.topic !== selectedTopic) return false;
      const diff = q.difficulty || 'medium';
      if (selectedDifficulty !== 'all' && diff !== selectedDifficulty) return false;
      if (keyword) {
        const inQuestion = q.question.toLowerCase().includes(keyword);
        const inExplanation = (q.explanation || '').toLowerCase().includes(keyword);
        if (!inQuestion && !inExplanation) return false;
      }
      return true;
    });
  }, [questions, selectedTopic, selectedDifficulty, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedQuestions = filteredQuestions.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleFilterChange = (setter) => (value) => {
    setter(value);
    setCurrentPage(1);
  };

  return (
    <div className="manager-container">
      {/* Header */}
      <div className="manager-header">
        <div>
          <h2 className="inline-icon">
            <Settings size={24} /> Quản lý ngân hàng câu hỏi
          </h2>
          <p className="subtitle">Thêm, sửa, xoá, cài đặt thời gian và sao lưu câu hỏi</p>
        </div>
        <div className="manager-actions">
          <button onClick={handleLogout} className="btn btn-secondary inline-icon">
            <LogOut size={16} /> Đăng xuất
          </button>
        </div>
      </div>

      {/* Thông báo */}
      {notification && (
        <div className={`notification-bar ${notification.type}`}>
          <span>{notification.message}</span>
          <button onClick={() => setNotification(null)} aria-label="Đóng thông báo">
            <X size={18} />
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="manager-toolbar card">
        <div className="toolbar-left">
          <button className="btn btn-primary inline-icon" onClick={handleOpenAdd}>
            <Plus size={16} /> Thêm câu hỏi
          </button>
          <button className="btn btn-ai inline-icon" onClick={handleOpenAIModal}>
            <Sparkles size={16} /> Tạo đề bằng AI
          </button>
          <button className="btn btn-outline inline-icon" onClick={() => setShowImportModal(true)}>
            <Upload size={16} /> Import JSON
          </button>
          <button className="btn btn-outline inline-icon" onClick={handleExport}>
            <Download size={16} /> Export JSON
          </button>
          <button
            className="btn btn-outline inline-icon"
            onClick={() => {
              setTimerError(null);
              setShowTimerModal(true);
            }}
          >
            <Clock size={16} /> Cài đặt thời gian
          </button>
        </div>

        <div className="toolbar-filters">
          <div className="search-input-wrap">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleFilterChange(setSearchQuery)(e.target.value)}
              placeholder="Tìm câu hỏi..."
              className="search-input"
            />
          </div>

          <select
            value={selectedTopic}
            onChange={(e) => handleFilterChange(setSelectedTopic)(e.target.value)}
            className="topic-filter-select"
            aria-label="Lọc theo chủ đề"
          >
            {TOPICS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label} ({t.value === 'all' ? questions.length : questions.filter((q) => q.topic === t.value).length})
              </option>
            ))}
          </select>

          <select
            value={selectedDifficulty}
            onChange={(e) => handleFilterChange(setSelectedDifficulty)(e.target.value)}
            className="topic-filter-select"
            aria-label="Lọc theo độ khó"
          >
            {DIFFICULTIES.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Bảng câu hỏi */}
      {loading ? (
        <Loading variant="table" />
      ) : filteredQuestions.length === 0 ? (
        <div className="card empty-state">
          <h3>Không tìm thấy câu hỏi phù hợp.</h3>
          <p>Thử đổi bộ lọc, từ khoá tìm kiếm, hoặc bấm "Thêm câu hỏi" mới.</p>
        </div>
      ) : (
        <div className="card table-responsive">
          <table className="question-table">
            <thead>
              <tr>
                <th style={{ width: '60px' }}>ID</th>
                <th style={{ width: '85px' }}>Chủ đề</th>
                <th style={{ width: '105px' }}>Độ khó</th>
                <th>Câu hỏi</th>
                <th style={{ width: '130px' }}>Đáp án đúng</th>
                <th style={{ width: '150px', textAlign: 'center' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {paginatedQuestions.map((q) => {
                const diff = q.difficulty || 'medium';
                return (
                  <tr key={q.id}>
                    <td><strong>#{q.id}</strong></td>
                    <td>
                      <span className={`badge badge-${q.topic}`}>
                        {q.topic.toUpperCase()}
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-diff-${diff}`}>
                        {DIFFICULTY_LABELS[diff] || diff}
                      </span>
                    </td>
                    <td>
                      <div className="table-question-title">{q.question}</div>
                      {q.explanation && (
                        <div className="table-explanation inline-icon-start">
                          <Lightbulb size={14} style={{ flexShrink: 0, marginTop: '2px', color: '#d97706' }} />
                          <span>{q.explanation}</span>
                        </div>
                      )}
                    </td>
                    <td>
                      <span className="badge-answer">
                        {q.options[q.answer] || `Đáp án #${q.answer + 1}`}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div className="table-actions">
                        <button
                          className="btn-sm btn-edit inline-icon"
                          onClick={() => handleOpenEdit(q)}
                        >
                          <Pencil size={14} /> Sửa
                        </button>
                        <button
                          className="btn-sm btn-delete inline-icon"
                          onClick={() => setDeleteTarget({ id: q.id, question: q.question })}
                        >
                          <Trash2 size={14} /> Xoá
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Phân trang */}
          {totalPages > 1 && (
            <div className="pagination-bar">
              <span className="pagination-info">
                Hiển thị {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredQuestions.length)} / {filteredQuestions.length} câu
              </span>
              <div className="pagination-controls">
                <button
                  type="button"
                  className="btn btn-outline btn-sm inline-icon"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} /> Trước
                </button>
                <span className="pagination-page">
                  Trang {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-outline btn-sm inline-icon"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                >
                  Sau <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL THÊM / SỬA CÂU HỎI */}
      {showModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="inline-icon">
                {editingQuestion ? (
                  <>
                    <Pencil size={18} /> Chỉnh sửa câu hỏi
                  </>
                ) : (
                  <>
                    <Plus size={18} /> Thêm câu hỏi mới
                  </>
                )}
              </h3>
              <button className="btn-close" onClick={() => setShowModal(false)} aria-label="Đóng">
                <X size={20} />
              </button>
            </div>

            {formError && <div className="error-alert">{formError}</div>}

            <form onSubmit={handleSaveQuestion}>
              <div className="form-row-2">
                <div className="form-group">
                  <label>Chủ đề</label>
                  <select
                    value={formData.topic}
                    onChange={(e) => setFormData({ ...formData, topic: e.target.value })}
                    required
                  >
                    <option value="html">HTML</option>
                    <option value="css">CSS</option>
                    <option value="js">JavaScript</option>
                    <option value="react">React</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Độ khó</label>
                  <select
                    value={formData.difficulty}
                    onChange={(e) => setFormData({ ...formData, difficulty: e.target.value })}
                    required
                  >
                    <option value="easy">Dễ</option>
                    <option value="medium">Trung bình</option>
                    <option value="hard">Khó</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>Nội dung câu hỏi (hỗ trợ markdown ```js ... ```)</label>
                <textarea
                  rows="3"
                  value={formData.question}
                  onChange={(e) => setFormData({ ...formData, question: e.target.value })}
                  placeholder="Nhập nội dung câu hỏi..."
                  required
                />
              </div>

              <div className="form-group">
                <label>Các lựa chọn đáp án (chọn radio để đánh dấu đáp án đúng)</label>
                <div className="options-edit-list">
                  {formData.options.map((opt, idx) => (
                    <div key={idx} className="option-edit-row">
                      <input
                        type="radio"
                        name="correctAnswer"
                        checked={formData.answer === idx}
                        onChange={() => setFormData({ ...formData, answer: idx })}
                        title="Chọn làm đáp án đúng"
                      />
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => handleOptionChange(idx, e.target.value)}
                        placeholder={`Đáp án ${idx + 1}`}
                        required
                      />
                      {formData.options.length > 2 && (
                        <button
                          type="button"
                          className="btn-icon-delete"
                          onClick={() => handleRemoveOption(idx)}
                          title="Xoá đáp án này"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ marginTop: '8px' }}
                  onClick={handleAddOption}
                >
                  + Thêm đáp án lựa chọn
                </button>
              </div>

              <div className="form-group">
                <label>Giải thích chi tiết (tùy chọn)</label>
                <textarea
                  rows="2"
                  value={formData.explanation}
                  onChange={(e) => setFormData({ ...formData, explanation: e.target.value })}
                  placeholder="Giải thích vì sao đáp án này đúng..."
                />
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowModal(false)}
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Đang lưu...' : 'Lưu câu hỏi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL XÁC NHẬN XOÁ CÂU HỎI */}
      {deleteTarget && (
        <div className="modal-backdrop modal-backdrop-top">
          <div className="modal-card confirm-modal-card">
            <div className="modal-header">
              <h3 className="inline-icon" style={{ color: 'var(--secondary)' }}>
                <AlertTriangle size={20} /> Xác nhận xoá câu hỏi
              </h3>
              <button
                className="btn-close"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                aria-label="Đóng"
              >
                <X size={20} />
              </button>
            </div>

            <div className="confirm-modal-body">
              <p>Bạn có chắc chắn muốn xoá câu hỏi <strong>#{deleteTarget.id}</strong>?</p>
              <p className="helper-text" style={{ marginTop: '8px' }}>
                "{deleteTarget.question}"
              </p>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Huỷ
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                {deleting ? 'Đang xoá...' : 'Xoá câu hỏi'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CÀI ĐẶT THỜI GIAN LÀM BÀI */}
      {showTimerModal && (
        <div className="modal-backdrop">
          <div className="modal-card confirm-modal-card">
            <div className="modal-header">
              <h3 className="inline-icon">
                <Clock size={18} /> Cài đặt thời gian (Theo chủ đề)
              </h3>
              <button
                className="btn-close"
                onClick={() => setShowTimerModal(false)}
                disabled={timerSaving}
                aria-label="Đóng"
              >
                <X size={20} />
              </button>
            </div>

            {timerError && <div className="error-alert">{timerError}</div>}

            <form onSubmit={handleSaveTimerSettings}>
              <div className="form-group">
                <label>Cách tính thời gian</label>
                <div className="radio-group">
                  <label className="radio-label">
                    <input
                      type="radio"
                      name="timerMode"
                      value="per_question"
                      checked={timerForm.mode === 'per_question'}
                      onChange={() => setTimerForm({ ...timerForm, mode: 'per_question' })}
                    />
                    <div>
                      <strong>Tính theo số câu</strong>
                      <div className="helper-text">Mỗi câu có số giây cố định (VD: 10 câu × 30 giây = 5 phút).</div>
                    </div>
                  </label>

                  <label className="radio-label">
                    <input
                      type="radio"
                      name="timerMode"
                      value="fixed"
                      checked={timerForm.mode === 'fixed'}
                      onChange={() => setTimerForm({ ...timerForm, mode: 'fixed' })}
                    />
                    <div>
                      <strong>Tổng thời gian cố định</strong>
                      <div className="helper-text">Cố định tổng số phút cho mỗi lượt làm theo chủ đề.</div>
                    </div>
                  </label>
                </div>
              </div>

              {timerForm.mode === 'per_question' ? (
                <div className="form-group">
                  <label htmlFor="secondsPerQuestion">Số giây cho mỗi câu (5–600 giây)</label>
                  <input
                    id="secondsPerQuestion"
                    type="number"
                    min="5"
                    max="600"
                    value={timerForm.secondsPerQuestion}
                    onChange={(e) => setTimerForm({ ...timerForm, secondsPerQuestion: e.target.value })}
                    required
                  />
                </div>
              ) : (
                <div className="form-group">
                  <label htmlFor="fixedMinutes">Tổng thời gian (1–180 phút)</label>
                  <input
                    id="fixedMinutes"
                    type="number"
                    min="1"
                    max="180"
                    value={timerForm.fixedMinutes}
                    onChange={(e) => setTimerForm({ ...timerForm, fixedMinutes: e.target.value })}
                    required
                  />
                </div>
              )}

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowTimerModal(false)}
                  disabled={timerSaving}
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={timerSaving}
                >
                  {timerSaving ? 'Đang lưu...' : 'Lưu cài đặt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL IMPORT JSON */}
      {showImportModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="inline-icon">
                <Upload size={18} /> Import câu hỏi từ file JSON
              </h3>
              <button className="btn-close" onClick={() => setShowImportModal(false)} aria-label="Đóng">
                <X size={20} />
              </button>
            </div>

            {importError && <div className="error-alert">{importError}</div>}

            <div className="form-group">
              <label>1. Chọn file JSON từ máy tính</label>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
              />
              {importData && (
                <p className="helper-text success-text inline-icon">
                  <CheckCircle2 size={16} /> Đã nhận diện được <strong>{importData.length}</strong> câu hỏi trong file.
                </p>
              )}
            </div>

            <div className="form-group">
              <label>2. Chế độ Import</label>
              <div className="radio-group">
                <label className="radio-label">
                  <input
                    type="radio"
                    name="importMode"
                    value="merge"
                    checked={importMode === 'merge'}
                    onChange={() => setImportMode('merge')}
                  />
                  <div>
                    <strong>Thêm vào (Gộp)</strong>
                    <div className="helper-text">Giữ nguyên các câu hỏi cũ, thêm các câu mới, tự động bỏ qua nếu câu hỏi bị trùng.</div>
                  </div>
                </label>

                <label className="radio-label warning-box">
                  <input
                    type="radio"
                    name="importMode"
                    value="replace"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                  />
                  <div>
                    <strong style={{ color: '#c0392b' }}>Thay thế (Xoá bộ cũ)</strong>
                    <div className="helper-text">Xoá toàn bộ ngân hàng câu hỏi hiện tại và thay thế hoàn toàn bằng bộ câu hỏi từ file này.</div>
                  </div>
                </label>
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setShowImportModal(false)}
              >
                Đóng
              </button>
              <button
                type="button"
                className={`btn ${importMode === 'replace' ? 'btn-secondary' : 'btn-primary'}`}
                disabled={!importData || importLoading}
                onClick={handleExecuteImport}
              >
                {importLoading ? 'Đang xử lý...' : (importMode === 'replace' ? 'Thay thế toàn bộ' : 'Import câu hỏi')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL TẠO CÂU HỎI BẰNG AI */}
      {showAIModal && (
        <div className="modal-backdrop">
          <div className="modal-card ai-modal-card">
            <div className="modal-header">
              <h3 className="inline-icon">
                <Sparkles size={18} style={{ color: '#8b5cf6' }} /> Tạo đề trắc nghiệm bằng AI
              </h3>
              <button
                className="btn-close"
                onClick={() => setShowAIModal(false)}
                disabled={aiLoading || aiSaving}
                aria-label="Đóng"
              >
                <X size={20} />
              </button>
            </div>

            {aiError && <div className="error-alert">{aiError}</div>}

            {aiStep === 'prompt' ? (
              <form onSubmit={handleGenerateAI}>
                <div className="form-row-2">
                  <div className="form-group">
                    <label>Chủ đề</label>
                    <select
                      value={aiForm.topic}
                      onChange={(e) => setAiForm({ ...aiForm, topic: e.target.value })}
                      disabled={aiLoading}
                    >
                      <option value="all">Tất cả (HTML, CSS, JS, React)</option>
                      <option value="html">HTML</option>
                      <option value="css">CSS</option>
                      <option value="js">JavaScript</option>
                      <option value="react">React</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Độ khó</label>
                    <select
                      value={aiForm.difficulty}
                      onChange={(e) => setAiForm({ ...aiForm, difficulty: e.target.value })}
                      disabled={aiLoading}
                    >
                      <option value="random">Ngẫu nhiên (Dễ / TB / Khó)</option>
                      <option value="easy">Dễ</option>
                      <option value="medium">Trung bình</option>
                      <option value="hard">Khó</option>
                    </select>
                  </div>
                </div>

                <div className="form-row-2">
                  <div className="form-group">
                    <label>Số câu</label>
                    <input
                      type="number"
                      min="1"
                      value={aiForm.count}
                      onChange={(e) => setAiForm({ ...aiForm, count: e.target.value })}
                      disabled={aiLoading}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Model AI</label>
                    <select
                      value={aiForm.model}
                      onChange={(e) => setAiForm({ ...aiForm, model: e.target.value })}
                      disabled={aiLoading}
                    >
                      {aiModels.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>Mô tả thêm (tùy chọn — bỏ trống để AI tự chọn kiến thức trọng tâm)</label>
                  <textarea
                    rows="3"
                    value={aiForm.prompt}
                    onChange={(e) => setAiForm({ ...aiForm, prompt: e.target.value })}
                    placeholder="Có thể bỏ trống, hoặc nhập chi tiết hơn (VD: Tập trung vào useEffect, cleanup function và có đoạn code ví dụ)..."
                    disabled={aiLoading}
                  />
                </div>

                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setShowAIModal(false)}
                    disabled={aiLoading}
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    className="btn btn-ai inline-icon"
                    disabled={aiLoading}
                  >
                    <Sparkles size={16} />
                    {aiLoading ? 'AI đang soạn đề...' : 'Tạo câu hỏi'}
                  </button>
                </div>
              </form>
            ) : (
              <div>
                <div className="ai-preview-topbar">
                  <span>
                    Đã tạo <strong>{aiQuestions.length}</strong> câu · Đang chọn{' '}
                    <strong>{aiSelected.filter(Boolean).length}</strong> câu
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      const allSelected = aiSelected.every(Boolean);
                      setAiSelected(aiQuestions.map(() => !allSelected));
                    }}
                  >
                    {aiSelected.every(Boolean) ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                  </button>
                </div>

                <div className="ai-preview-list">
                  {aiQuestions.map((q, idx) => (
                    <label
                      key={idx}
                      className={`ai-preview-item ${aiSelected[idx] ? 'selected' : ''}`}
                    >
                      <div className="ai-preview-head">
                        <input
                          type="checkbox"
                          checked={!!aiSelected[idx]}
                          onChange={() => {
                            const next = [...aiSelected];
                            next[idx] = !next[idx];
                            setAiSelected(next);
                          }}
                        />
                        <strong>Câu {idx + 1}</strong>
                        <span className={`badge badge-${q.topic}`}>{q.topic.toUpperCase()}</span>
                        <span className={`badge badge-diff-${q.difficulty || 'medium'}`}>
                          {DIFFICULTY_LABELS[q.difficulty || 'medium']}
                        </span>
                      </div>

                      <div className="ai-preview-question">
                        <FormattedText text={q.question} />
                      </div>

                      <ul className="ai-preview-options">
                        {q.options.map((opt, optIdx) => (
                          <li
                            key={optIdx}
                            className={optIdx === q.answer ? 'is-correct' : ''}
                          >
                            {optIdx + 1}. {opt}
                          </li>
                        ))}
                      </ul>

                      {q.explanation && (
                        <div className="table-explanation" style={{ marginTop: '6px' }}>
                          <FormattedText text={q.explanation} />
                        </div>
                      )}
                    </label>
                  ))}
                </div>

                <div className="modal-footer" style={{ flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setAiStep('prompt')}
                    disabled={aiSaving}
                  >
                    ← Nhập lại prompt
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => handleSaveAIQuestions('replace')}
                    disabled={aiSaving || aiSelected.filter(Boolean).length === 0}
                  >
                    {aiForm.topic === 'all' ? 'Ghi đè tất cả' : `Ghi đè ${aiForm.topic.toUpperCase()}`}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleSaveAIQuestions('merge')}
                    disabled={aiSaving || aiSelected.filter(Boolean).length === 0}
                  >
                    {aiSaving
                      ? 'Đang lưu...'
                      : `Thêm ${aiSelected.filter(Boolean).length} câu`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL XÁC NHẬN GHI ĐÈ TỪ AI */}
      {showAIReplaceConfirmModal && (
        <div className="modal-backdrop modal-backdrop-top">
          <div className="modal-card confirm-modal-card">
            <div className="modal-header">
              <h3 className="inline-icon" style={{ color: 'var(--secondary)' }}>
                <AlertTriangle size={20} />{' '}
                {aiForm.topic === 'all'
                  ? 'Xác nhận ghi đè tất cả chủ đề'
                  : `Xác nhận ghi đè chủ đề ${aiForm.topic.toUpperCase()}`}
              </h3>
              <button
                className="btn-close"
                onClick={() => setShowAIReplaceConfirmModal(false)}
                disabled={aiSaving}
                aria-label="Đóng"
              >
                <X size={20} />
              </button>
            </div>

            <div className="confirm-modal-body">
              {aiForm.topic === 'all' ? (
                <>
                  <p>
                    <strong>Bạn có chắc muốn xoá toàn bộ câu hỏi của cả 4 chủ đề và thay bằng bộ câu hỏi AI vừa tạo?</strong>
                  </p>
                  <p className="helper-text" style={{ marginTop: '8px' }}>
                    Thao tác này không thể hoàn tác. Hiện có <strong>{questions.length}</strong> câu hỏi cũ sẽ bị xoá và thay bằng{' '}
                    <strong>{aiSelected.filter(Boolean).length}</strong> câu hỏi mới.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    <strong>
                      Bạn có chắc muốn xoá toàn bộ câu hỏi chủ đề {aiForm.topic.toUpperCase()} và thay bằng bộ câu hỏi AI vừa tạo?
                    </strong>
                  </p>
                  <p className="helper-text" style={{ marginTop: '8px' }}>
                    Hiện có <strong>{questions.filter((q) => q.topic === aiForm.topic).length}</strong> câu chủ đề{' '}
                    <strong>{aiForm.topic.toUpperCase()}</strong> sẽ bị thay bằng{' '}
                    <strong>{aiSelected.filter(Boolean).length}</strong> câu mới. Các chủ đề khác vẫn được giữ nguyên.
                  </p>
                </>
              )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setShowAIReplaceConfirmModal(false)}
                disabled={aiSaving}
              >
                Huỷ
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => runSaveAIQuestions('replace')}
                disabled={aiSaving}
              >
                {aiSaving ? 'Đang ghi đè...' : 'Xác nhận ghi đè'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL XÁC NHẬN THAY THẾ TOÀN BỘ */}
      {showReplaceConfirmModal && (
        <div className="modal-backdrop modal-backdrop-top">
          <div className="modal-card confirm-modal-card">
            <div className="modal-header">
              <h3 className="inline-icon" style={{ color: 'var(--secondary)' }}>
                <AlertTriangle size={20} /> Xác nhận thay thế
              </h3>
              <button
                className="btn-close"
                onClick={() => setShowReplaceConfirmModal(false)}
                disabled={importLoading}
                aria-label="Đóng"
              >
                <X size={20} />
              </button>
            </div>

            <div className="confirm-modal-body">
              <p>
                <strong>Bạn có chắc muốn xoá toàn bộ câu hỏi cũ và thay bằng bộ mới?</strong>
              </p>
              <p className="helper-text" style={{ marginTop: '8px' }}>
                Thao tác này không thể hoàn tác. Hiện có <strong>{questions.length}</strong> câu hỏi cũ sẽ bị xoá và thay bằng <strong>{importData?.length || 0}</strong> câu hỏi mới.
              </p>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setShowReplaceConfirmModal(false)}
                disabled={importLoading}
              >
                Huỷ
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={runImport}
                disabled={importLoading}
              >
                {importLoading ? 'Đang thay thế...' : 'Xác nhận thay thế'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Manager;
