const express = require('express');
const router = express.Router();
const { z } = require('zod');
const rateLimit = require('express-rate-limit');
const { requireAdmin } = require('../middleware/auth');
const { questionSchema } = require('../validators/question');

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { error: 'Bạn đã tạo đề AI quá nhanh. Vui lòng đợi 1 phút rồi thử lại.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODELS = [
  { value: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' },
  { value: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash' },
  { value: 'gemini-flash-latest', label: 'Gemini Flash Latest' },
  { value: 'gemini-pro-latest', label: 'Gemini Pro Latest' },
];

const EXCLUDED_MODEL_KEYWORDS = [
  'tts',
  'image',
  'nano-banana',
  'lyria',
  'robotics',
  'computer-use',
  'transcribe',
  'deep-research',
  'antigravity',
];

let cachedModels = null;
let cachedAt = 0;
const MODELS_CACHE_TTL_MS = 10 * 60 * 1000;

const generateRequestSchema = z.object({
  topic: z.enum(['html', 'css', 'js', 'react', 'all'], {
    errorMap: () => ({ message: 'Chủ đề phải là: html, css, js, react hoặc all' }),
  }),
  difficulty: z.enum(['easy', 'medium', 'hard', 'random']).optional().default('medium'),
  count: z.number().int('Số câu phải là số nguyên').min(1, 'Tối thiểu 1 câu').optional().default(5),
  prompt: z.string().trim().max(1000, 'Prompt tối đa 1000 ký tự').optional().default(''),
  model: z.string().trim().regex(/^[a-z0-9._-]+$/i, 'Tên model AI không hợp lệ').optional(),
});

const TOPIC_NAMES = {
  html: 'HTML5',
  css: 'CSS3',
  js: 'JavaScript (ES6+)',
  react: 'React',
  all: 'Tất cả 4 chủ đề Frontend (HTML5, CSS3, JavaScript, React) phân bổ đều',
};

const DIFFICULTY_NAMES = {
  easy: 'Dễ (cơ bản)',
  medium: 'Trung bình (thực hành)',
  hard: 'Khó (chuyên sâu / phỏng vấn)',
  random: 'Ngẫu nhiên (trộn đều các mức độ easy, medium và hard)',
};

// GET /ai/models - Tự động lấy danh sách model Gemini hỗ trợ generateContent (Admin)
router.get('/models', requireAdmin, async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.json({ models: FALLBACK_MODELS, source: 'fallback' });
  }

  const now = Date.now();
  if (cachedModels && now - cachedAt < MODELS_CACHE_TTL_MS) {
    return res.json({ models: cachedModels, source: 'cache' });
  }

  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      headers: { 'x-goog-api-key': apiKey },
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok || !Array.isArray(data.models)) {
      return res.json({ models: FALLBACK_MODELS, source: 'fallback' });
    }

    const dynamicModels = data.models
      .filter((m) => {
        const methods = m.supportedGenerationMethods || [];
        if (!methods.includes('generateContent')) return false;
        const id = (m.name || '').replace(/^models\//, '').toLowerCase();
        if (!id.includes('gemini')) return false;
        return !EXCLUDED_MODEL_KEYWORDS.some((kw) => id.includes(kw));
      })
      .map((m) => {
        const value = m.name.replace(/^models\//, '');
        return {
          value,
          label: m.displayName || value,
        };
      });

    if (dynamicModels.length === 0) {
      return res.json({ models: FALLBACK_MODELS, source: 'fallback' });
    }

    cachedModels = dynamicModels;
    cachedAt = now;
    res.json({ models: dynamicModels, source: 'live' });
  } catch {
    res.json({ models: FALLBACK_MODELS, source: 'fallback' });
  }
});

// POST /ai/generate-questions - Dùng Gemini AI sinh câu hỏi trắc nghiệm (Admin)
router.post('/generate-questions', requireAdmin, aiLimiter, async (req, res, next) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'Server chưa cấu hình GEMINI_API_KEY.' });
    }

    const parsed = generateRequestSchema.safeParse({
      ...req.body,
      count: req.body?.count !== undefined ? Number(req.body.count) : 5,
    });
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => i.message).join('; ');
      return res.status(400).json({ error: issues });
    }

    const { topic, difficulty, count, prompt, model: requestedModel } = parsed.data;

    const topicRule = topic === 'all'
      ? '  "topic": "html" hoặc "css" hoặc "js" hoặc "react" (phân bổ đều các chủ đề),'
      : `  "topic": "${topic}",`;

    const difficultyRule = difficulty === 'random'
      ? '  "difficulty": "easy" hoặc "medium" hoặc "hard" (phân bổ ngẫu nhiên các mức độ),'
      : `  "difficulty": "${difficulty}",`;

    const systemInstruction = [
      'Bạn là giảng viên Frontend giàu kinh nghiệm.',
      'Hãy tạo câu hỏi trắc nghiệm tiếng Việt rõ ràng, chính xác, không mơ hồ.',
      `Trả về DUY NHẤT một mảng JSON gồm đúng ${count} phần tử.`,
      'Mỗi phần tử có cấu trúc:',
      '{',
      topicRule,
      difficultyRule,
      '  "question": "Nội dung câu hỏi (có thể dùng markdown ```js ... ``` nếu có đoạn code)",',
      '  "options": ["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"],',
      '  "answer": 0,',
      '  "explanation": "Giải thích ngắn gọn vì sao đáp án đúng"',
      '}',
      'Quy tắc bắt buộc:',
      '- options luôn có đúng 4 lựa chọn khác nhau, không rỗng.',
      '- answer là số nguyên từ 0 đến 3, chỉ đúng vị trí đáp án đúng trong options.',
      '- Không bọc markdown ```json bên ngoài, chỉ trả JSON hợp lệ.',
    ].join('\n');

    const detailPrompt = prompt || 'Tạo các câu hỏi đa dạng, thực tế, trọng tâm và hay gặp khi ôn tập hoặc phỏng vấn về chủ đề này.';
    const userPrompt = `Chủ đề: ${TOPIC_NAMES[topic]}\nĐộ khó: ${DIFFICULTY_NAMES[difficulty]}\nSố lượng câu: ${count}\nYêu cầu chi tiết: ${detailPrompt}`;

    const primaryModel = requestedModel || process.env.GEMINI_MODEL || DEFAULT_MODEL;
    const candidateModels = [
      primaryModel,
      ...['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest'].filter(
        (m) => m !== primaryModel
      ),
    ];

    const requestBody = JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: 'application/json',
      },
    });

    let aiResponse = null;
    let aiJson = {};
    let modelUsed = primaryModel;

    for (const candidate of candidateModels) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${candidate}:generateContent`;
      aiResponse = await fetch(geminiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: requestBody,
      });

      aiJson = await aiResponse.json().catch(() => ({}));
      modelUsed = candidate;

      if (aiResponse.ok) break;

      const msg = (aiJson?.error?.message || '').toLowerCase();
      const isOverloaded =
        aiResponse.status === 503 ||
        aiResponse.status === 429 ||
        msg.includes('high demand') ||
        msg.includes('overloaded');

      // Chỉ fallback sang model khác khi model hiện tại bị quá tải tạm thời
      if (!isOverloaded) break;
    }

    if (!aiResponse || !aiResponse.ok) {
      const apiMsg = aiJson?.error?.message || `Gemini API lỗi (HTTP ${aiResponse?.status || 502})`;
      return res.status(502).json({ error: `Không thể tạo câu hỏi từ AI: ${apiMsg}` });
    }

    const rawText = aiJson?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return res.status(502).json({ error: 'AI không trả về nội dung hợp lệ. Vui lòng thử lại.' });
    }

    let generatedArray;
    try {
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      generatedArray = JSON.parse(cleaned);
    } catch {
      return res.status(502).json({ error: 'AI trả về dữ liệu không phải JSON hợp lệ. Vui lòng thử lại.' });
    }

    if (!Array.isArray(generatedArray)) {
      return res.status(502).json({ error: 'AI trả về sai định dạng mảng câu hỏi.' });
    }

    const validTopics = ['html', 'css', 'js', 'react'];
    const validDiffs = ['easy', 'medium', 'hard'];
    const validQuestions = [];
    for (const item of generatedArray) {
      const rawTopic = typeof item?.topic === 'string' ? item.topic.toLowerCase() : '';
      const resolvedTopic = topic === 'all'
        ? (validTopics.includes(rawTopic)
            ? rawTopic
            : validTopics[Math.floor(Math.random() * validTopics.length)])
        : topic;

      const resolvedDifficulty = difficulty === 'random'
        ? (validDiffs.includes(item?.difficulty)
            ? item.difficulty
            : validDiffs[Math.floor(Math.random() * validDiffs.length)])
        : difficulty;

      const normalized = {
        ...item,
        topic: resolvedTopic,
        difficulty: resolvedDifficulty,
      };
      const check = questionSchema.safeParse(normalized);
      if (check.success) {
        validQuestions.push(check.data);
      }
    }

    if (validQuestions.length === 0) {
      return res.status(502).json({ error: 'Các câu hỏi AI sinh ra không đạt chuẩn kiểm tra. Vui lòng thử lại với prompt rõ hơn.' });
    }

    res.json({
      questions: validQuestions,
      modelUsed,
      message:
        modelUsed !== primaryModel
          ? `AI đã tạo thành công ${validQuestions.length} câu hỏi (tự chuyển sang ${modelUsed} do ${primaryModel} đang bận).`
          : `AI đã tạo thành công ${validQuestions.length} câu hỏi.`,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
