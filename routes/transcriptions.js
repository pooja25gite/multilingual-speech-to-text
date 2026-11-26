const express = require('express');
const router  = express.Router();
const pool    = require('../config/db');

// ============================================================
// GET /api/transcriptions
// List all transcriptions, newest first
// Optional query: ?search=keyword
// ============================================================
router.get('/', async (req, res) => {
    try {
        const { search } = req.query;
        let query, params;

        if (search && search.trim()) {
            query = `
                SELECT id, title, content, language, duration_ms, word_count, created_at, updated_at
                FROM transcriptions
                WHERE content ILIKE $1 OR title ILIKE $1
                ORDER BY created_at DESC
            `;
            params = [`%${search.trim()}%`];
        } else {
            query = `
                SELECT id, title, content, language, duration_ms, word_count, created_at, updated_at
                FROM transcriptions
                ORDER BY created_at DESC
            `;
            params = [];
        }

        const result = await pool.query(query, params);
        res.json({ success: true, count: result.rowCount, data: result.rows });
    } catch (err) {
        console.error('GET /transcriptions error:', err);
        res.status(500).json({ success: false, message: 'Failed to fetch transcriptions' });
    }
});

// ============================================================
// GET /api/transcriptions/:id
// Get a single transcription by ID
// ============================================================
router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query(
            'SELECT * FROM transcriptions WHERE id = $1',
            [id]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ success: false, message: 'Transcription not found' });
        }
        res.json({ success: true, data: result.rows[0] });
    } catch (err) {
        console.error('GET /transcriptions/:id error:', err);
        res.status(500).json({ success: false, message: 'Failed to fetch transcription' });
    }
});

// ============================================================
// POST /api/transcriptions
// Save a new transcription
// Body: { title, content, language, duration_ms }
// ============================================================
router.post('/', async (req, res) => {
    try {
        const { title, content, language, duration_ms } = req.body;

        if (!content || content.trim() === '') {
            return res.status(400).json({ success: false, message: 'Content is required' });
        }

        const result = await pool.query(
            `INSERT INTO transcriptions (title, content, language, duration_ms)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [
                title      || 'Untitled',
                content.trim(),
                language   || 'en-IN',
                duration_ms || null
            ]
        );

        res.status(201).json({ success: true, data: result.rows[0] });
    } catch (err) {
        console.error('POST /transcriptions error:', err);
        res.status(500).json({ success: false, message: 'Failed to save transcription' });
    }
});

// ============================================================
// PUT /api/transcriptions/:id
// Update title or content of a transcription
// Body: { title?, content?, language? }
// ============================================================
router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { title, content, language } = req.body;

        // Check exists
        const existing = await pool.query('SELECT id FROM transcriptions WHERE id = $1', [id]);
        if (existing.rowCount === 0) {
            return res.status(404).json({ success: false, message: 'Transcription not found' });
        }

        const result = await pool.query(
            `UPDATE transcriptions
             SET title    = COALESCE($1, title),
                 content  = COALESCE($2, content),
                 language = COALESCE($3, language)
             WHERE id = $4
             RETURNING *`,
            [title || null, content ? content.trim() : null, language || null, id]
        );

        res.json({ success: true, data: result.rows[0] });
    } catch (err) {
        console.error('PUT /transcriptions/:id error:', err);
        res.status(500).json({ success: false, message: 'Failed to update transcription' });
    }
});

// ============================================================
// DELETE /api/transcriptions/:id
// Delete a transcription
// ============================================================
router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query(
            'DELETE FROM transcriptions WHERE id = $1 RETURNING id',
            [id]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ success: false, message: 'Transcription not found' });
        }
        res.json({ success: true, message: `Transcription ${id} deleted` });
    } catch (err) {
        console.error('DELETE /transcriptions/:id error:', err);
        res.status(500).json({ success: false, message: 'Failed to delete transcription' });
    }
});

// ============================================================
// GET /api/transcriptions/stats/summary
// Dashboard stats: total count, today count, language breakdown
// ============================================================
router.get('/stats/summary', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                COUNT(*)                                                   AS total,
                COUNT(*) FILTER (WHERE created_at::date = CURRENT_DATE)   AS today,
                SUM(word_count)                                            AS total_words,
                json_object_agg(language, lang_count)                     AS by_language
            FROM (
                SELECT language, COUNT(*) AS lang_count
                FROM transcriptions
                GROUP BY language
            ) lang_stats,
            (SELECT COUNT(*) FROM transcriptions) total_count,
            (SELECT COUNT(*) FROM transcriptions WHERE created_at::date = CURRENT_DATE) today_count,
            (SELECT SUM(word_count) FROM transcriptions) word_sum
        `);

        // simpler query that always works
        const stats = await pool.query(`
            SELECT
                (SELECT COUNT(*)  FROM transcriptions)                                    AS total,
                (SELECT COUNT(*)  FROM transcriptions WHERE created_at::date = CURRENT_DATE) AS today,
                (SELECT SUM(word_count) FROM transcriptions)                              AS total_words
        `);

        const byLang = await pool.query(`
            SELECT language, COUNT(*) AS count
            FROM transcriptions
            GROUP BY language
            ORDER BY count DESC
        `);

        res.json({
            success: true,
            data: {
                total:       parseInt(stats.rows[0].total),
                today:       parseInt(stats.rows[0].today),
                total_words: parseInt(stats.rows[0].total_words) || 0,
                by_language: byLang.rows
            }
        });
    } catch (err) {
        console.error('GET /stats/summary error:', err);
        res.status(500).json({ success: false, message: 'Failed to fetch stats' });
    }
});

module.exports = router;
