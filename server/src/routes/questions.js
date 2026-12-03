const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');
const { questionSchema, normalizeKey } = require('../validators/question');

// GET /questions - Lấy danh sách câu hỏi (công khai, hỗ trợ lọc theo topic và difficulty)
router.get('/', async (req, res, next) => {
  try {
    await db.ensureSchema();
    const { topic, difficulty } = req.query;

    let queryText = 'SELECT id, topic, difficulty, question, options, answer, explanation FROM questions';
    const conditions = [];
    const queryParams = [];

    if (topic) {
      const validTopics = ['html', 'css', 'js', 'react'];
      const normalizedTopic = topic.toLowerCase();
      if (!validTopics.includes(normalizedTopic)) {
        return res.status(400).json({ error: `Topic không hợp lệ. Chọn: ${validTopics.join(', ')}` });
      }
      queryParams.push(normalizedTopic);
      conditions.push(`topic = $${queryParams.length}`);
    }

    if (difficulty) {
      const validDifficulties = ['easy', 'medium', 'hard'];
      const normalizedDiff = difficulty.toLowerCase();
      if (!validDifficulties.includes(normalizedDiff)) {
        return res.status(400).json({ error: `Độ khó không hợp lệ. Chọn: ${validDifficulties.join(', ')}` });
      }
      queryParams.push(normalizedDiff);
      conditions.push(`difficulty = $${queryParams.length}`);
    }

    if (conditions.length > 0) {
      queryText += ' WHERE ' + conditions.join(' AND ');
    }

    queryText += ' ORDER BY id ASC';

    const result = await db.query(queryText, queryParams);
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// GET /questions/export - Xuất toàn bộ câu hỏi ra JSON (Admin)
router.get('/export', requireAdmin, async (req, res, next) => {
  try {
    await db.ensureSchema();
    const result = await db.query(
      'SELECT topic, difficulty, question, options, answer, explanation FROM questions ORDER BY id ASC'
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// POST /questions - Thêm 1 câu hỏi mới (Admin)
router.post('/', requireAdmin, async (req, res, next) => {
  try {
    await db.ensureSchema();
    const parseResult = questionSchema.safeParse(req.body);
    if (!parseResult.success) {
      const issues = parseResult.error.issues.map((i) => i.message).join('; ');
      return res.status(400).json({ error: issues });
    }

    const { topic, difficulty, question, options, answer, explanation } = parseResult.data;
    const key = normalizeKey(question);

    const existing = await db.query('SELECT id FROM questions WHERE question_key = $1', [key]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Câu hỏi này đã tồn tại trong hệ thống.' });
    }

    const result = await db.query(
      `INSERT INTO questions (topic, difficulty, question, question_key, options, answer, explanation)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, topic, difficulty, question, options, answer, explanation, created_at, updated_at`,
      [topic.toLowerCase(), difficulty, question, key, JSON.stringify(options), answer, explanation || '']
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Câu hỏi này đã tồn tại trong hệ thống.' });
    }
    next(error);
  }
});

// PUT /questions/:id - Sửa 1 câu hỏi (Admin)
router.put('/:id', requireAdmin, async (req, res, next) => {
  try {
    await db.ensureSchema();
    const questionId = parseInt(req.params.id, 10);
    if (isNaN(questionId)) {
      return res.status(400).json({ error: 'ID câu hỏi không hợp lệ.' });
    }

    const parseResult = questionSchema.safeParse(req.body);
    if (!parseResult.success) {
      const issues = parseResult.error.issues.map((i) => i.message).join('; ');
      return res.status(400).json({ error: issues });
    }

    const { topic, difficulty, question, options, answer, explanation } = parseResult.data;
    const key = normalizeKey(question);

    const duplicate = await db.query(
      'SELECT id FROM questions WHERE question_key = $1 AND id != $2',
      [key, questionId]
    );
    if (duplicate.rows.length > 0) {
      return res.status(409).json({ error: 'Câu hỏi này đã tồn tại trong hệ thống.' });
    }

    const result = await db.query(
      `UPDATE questions
       SET topic = $1, difficulty = $2, question = $3, question_key = $4, options = $5, answer = $6, explanation = $7, updated_at = NOW()
       WHERE id = $8
       RETURNING id, topic, difficulty, question, options, answer, explanation, created_at, updated_at`,
      [topic.toLowerCase(), difficulty, question, key, JSON.stringify(options), answer, explanation || '', questionId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy câu hỏi để cập nhật.' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Câu hỏi này đã tồn tại trong hệ thống.' });
    }
    next(error);
  }
});

// DELETE /questions/:id - Xoá 1 câu hỏi (Admin)
router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const questionId = parseInt(req.params.id, 10);
    if (isNaN(questionId)) {
      return res.status(400).json({ error: 'ID câu hỏi không hợp lệ.' });
    }

    const result = await db.query('DELETE FROM questions WHERE id = $1 RETURNING id', [questionId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy câu hỏi để xoá.' });
    }

    res.json({ message: 'Xoá câu hỏi thành công.', id: questionId });
  } catch (error) {
    next(error);
  }
});

// POST /questions/import - Import nhiều câu hỏi (mode: 'merge' hoặc 'replace') (Admin)
router.post('/import', requireAdmin, async (req, res, next) => {
  await db.ensureSchema();
  const { mode, questions, replaceTopic } = req.body;

  if (!['merge', 'replace'].includes(mode)) {
    return res.status(400).json({ error: 'Chế độ import phải là "merge" (Thêm vào) hoặc "replace" (Thay thế).' });
  }

  const validReplaceTopics = ['html', 'css', 'js', 'react', 'all'];
  if (replaceTopic && !validReplaceTopics.includes(replaceTopic)) {
    return res.status(400).json({ error: 'replaceTopic không hợp lệ.' });
  }

  if (!Array.isArray(questions)) {
    return res.status(400).json({ error: 'Dữ liệu questions phải là một mảng.' });
  }

  if (questions.length === 0) {
    return res.status(400).json({ error: 'Mảng câu hỏi rỗng, không có gì để import.' });
  }

  if (questions.length > 200) {
    return res.status(400).json({ error: 'Mỗi lần import tối đa 200 câu hỏi để đảm bảo hiệu năng server.' });
  }

  const validatedList = [];
  for (let i = 0; i < questions.length; i++) {
    const item = questions[i];
    const validation = questionSchema.safeParse(item);
    if (!validation.success) {
      const issues = validation.error.issues.map((iss) => iss.message).join('; ');
      return res.status(400).json({
        error: `Lỗi ở câu thứ ${i + 1} ("${item.question || 'Không tiêu đề'}"): ${issues}`,
      });
    }
    validatedList.push({
      ...validation.data,
      key: normalizeKey(validation.data.question),
    });
  }

  if (mode === 'replace') {
    const seenKeys = new Set();
    for (let i = 0; i < validatedList.length; i++) {
      const key = validatedList[i].key;
      if (seenKeys.has(key)) {
        return res.status(400).json({
          error: `File import có câu hỏi bị trùng lặp tại câu thứ ${i + 1}: "${validatedList[i].question}"`,
        });
      }
      seenKeys.add(key);
    }
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    if (mode === 'replace') {
      if (replaceTopic && replaceTopic !== 'all') {
        await client.query('DELETE FROM questions WHERE topic = $1', [replaceTopic]);
      } else {
        await client.query('DELETE FROM questions');
      }
    }

    let insertedCount = 0;
    let skippedCount = 0;

    for (const item of validatedList) {
      const insertResult = await client.query(
        `INSERT INTO questions (topic, difficulty, question, question_key, options, answer, explanation)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (question_key) DO NOTHING
         RETURNING id`,
        [
          item.topic.toLowerCase(),
          item.difficulty,
          item.question,
          item.key,
          JSON.stringify(item.options),
          item.answer,
          item.explanation || '',
        ]
      );

      if (insertResult.rows.length > 0) {
        insertedCount++;
      } else {
        skippedCount++;
      }
    }

    await client.query('COMMIT');

    if (mode === 'replace') {
      const scopeLabel = replaceTopic && replaceTopic !== 'all'
        ? `chủ đề ${replaceTopic.toUpperCase()}`
        : 'toàn bộ';
      res.json({
        message: `Đã ghi đè ${scopeLabel} bằng ${insertedCount} câu hỏi mới.`,
        inserted: insertedCount,
        skipped: 0,
      });
    } else {
      res.json({
        message: `Đã thêm ${insertedCount} câu, bỏ qua ${skippedCount} câu trùng.`,
        inserted: insertedCount,
        skipped: skippedCount,
      });
    }
  } catch (dbErr) {
    await client.query('ROLLBACK');
    next(dbErr);
  } finally {
    client.release();
  }
});

module.exports = router;
