const express = require('express');
const router = express.Router();
const { z } = require('zod');
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');

const timerSettingSchema = z.object({
  mode: z.enum(['per_question', 'fixed']),
  secondsPerQuestion: z.number().int().min(5, 'Tối thiểu 5 giây/câu').max(600, 'Tối đa 600 giây/câu'),
  fixedMinutes: z.number().int().min(1, 'Tối thiểu 1 phút').max(180, 'Tối đa 180 phút'),
});

// GET /settings - Lấy cấu hình thời gian làm bài (công khai)
router.get('/', async (req, res, next) => {
  try {
    await db.ensureSchema();
    const result = await db.query("SELECT value FROM settings WHERE key = 'quiz_timer'");
    const quizTimer = result.rows[0]?.value || db.DEFAULT_TIMER_SETTING;
    res.json({ quiz_timer: quizTimer });
  } catch (error) {
    next(error);
  }
});

// PUT /settings - Cập nhật cấu hình thời gian làm bài (Admin)
router.put('/', requireAdmin, async (req, res, next) => {
  try {
    await db.ensureSchema();
    const parsed = timerSettingSchema.safeParse(req.body);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => i.message).join('; ');
      return res.status(400).json({ error: issues });
    }

    const result = await db.query(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ('quiz_timer', $1, NOW())
       ON CONFLICT (key) DO UPDATE
       SET value = EXCLUDED.value, updated_at = NOW()
       RETURNING value`,
      [JSON.stringify(parsed.data)]
    );

    res.json({
      quiz_timer: result.rows[0].value,
      message: 'Đã lưu cấu hình thời gian làm bài.',
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
