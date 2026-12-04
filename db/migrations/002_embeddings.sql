-- Phase 7: Semantic Embeddings & Copilot Session Memory
CREATE TABLE IF NOT EXISTS item_embeddings (
    record_id TEXT PRIMARY KEY REFERENCES items(record_id) ON DELETE CASCADE,
    embedding_json JSONB NOT NULL,
    search_text TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_items_status ON items(status);
