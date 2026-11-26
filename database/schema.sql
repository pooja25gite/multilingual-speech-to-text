-- ============================================================
-- Procucev AI Assignment - Speech to Text Database Schema
-- Database: PostgreSQL
-- Run this file once to set up the database
-- ============================================================

-- Create the database (run this separately if needed)
-- CREATE DATABASE speechtodb;

-- Connect to the database before running the rest:
-- \c speechtodb

-- ============================================================
-- TABLE: transcriptions
-- Stores every saved transcription with metadata
-- ============================================================
CREATE TABLE IF NOT EXISTS transcriptions (
    id          SERIAL PRIMARY KEY,
    title       VARCHAR(255) NOT NULL DEFAULT 'Untitled',
    content     TEXT NOT NULL,
    language    VARCHAR(50)  NOT NULL DEFAULT 'en-IN',
    duration_ms INTEGER,                        -- recording duration in milliseconds
    word_count  INTEGER GENERATED ALWAYS AS (
                    array_length(string_to_array(trim(content), ' '), 1)
                ) STORED,
    created_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================
-- INDEX: speed up searches on created_at (dashboard listing)
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_transcriptions_created_at
    ON transcriptions (created_at DESC);

-- ============================================================
-- INDEX: full-text search on content
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_transcriptions_content_fts
    ON transcriptions USING gin(to_tsvector('english', content));

-- ============================================================
-- TRIGGER: auto-update updated_at on every row update
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_updated_at ON transcriptions;
CREATE TRIGGER set_updated_at
    BEFORE UPDATE ON transcriptions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================
-- Sample seed data (optional — comment out in production)
-- ============================================================
INSERT INTO transcriptions (title, content, language, duration_ms) VALUES
(
    'Sample Hindi-English Mix',
    'Mera naam Rahul hai and I work at a software company. Aaj bahut accha din hai, the weather is great today.',
    'hi-IN',
    8500
),
(
    'English Only Sample',
    'Hello, this is a test transcription. The quick brown fox jumps over the lazy dog.',
    'en-US',
    4200
),
(
    'Hindi Sample',
    'Namaste, main aapka swagat karta hoon is application mein. Yeh ek real-time speech to text application hai.',
    'hi-IN',
    6100
);
