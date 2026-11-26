require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');

const transcriptionsRouter = require('./routes/transcriptions');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static frontend files from /public
app.use(express.static(path.join(__dirname, 'public')));

// ── API Routes ────────────────────────────────────────────────
app.use('/api/transcriptions', transcriptionsRouter);

// Health-check endpoint
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Gemini proxy endpoint ─────────────────────────────────────
// Allows the frontend to call Gemini API without exposing the key
app.post('/api/gemini/transcribe', async (req, res) => {
    try {
        const { audioBase64, mimeType, language } = req.body;
        const apiKey = process.env.GEMINI_API_KEY;

        if (!apiKey) {
            return res.status(503).json({
                success: false,
                message: 'Gemini API key not configured. Using Web Speech API instead.'
            });
        }

        const { default: fetch } = await import('node-fetch').catch(() => {
            // node-fetch not installed; use https
            return { default: null };
        });

        if (!fetch) {
            return res.status(503).json({
                success: false,
                message: 'Server fetch not available. Using Web Speech API instead.'
            });
        }

        const prompt = language && language.startsWith('hi')
            ? 'Transcribe this audio accurately. The audio may contain Hindi, English, or a mix of both (Hinglish). Return only the transcribed text, nothing else.'
            : 'Transcribe this audio accurately. Return only the transcribed text, nothing else.';

        const geminiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{
                        parts: [
                            { text: prompt },
                            { inline_data: { mime_type: mimeType || 'audio/webm', data: audioBase64 } }
                        ]
                    }]
                })
            }
        );

        const data = await geminiRes.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';

        if (!text) {
            return res.status(500).json({ success: false, message: 'No transcription returned from Gemini' });
        }

        res.json({ success: true, text });
    } catch (err) {
        console.error('Gemini proxy error:', err);
        res.status(500).json({ success: false, message: 'Gemini transcription failed' });
    }
});

// ── Fallback: serve index.html for any non-API route ─────────
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ── Start server ──────────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`\n🎙️  Speech-to-Text App running at http://localhost:${PORT}`);
    console.log(`📋  API base: http://localhost:${PORT}/api/transcriptions`);
    console.log(`\nPress Ctrl+C to stop.\n`);
});
