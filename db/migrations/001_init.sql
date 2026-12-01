-- SongNhat Voice of Customer Insight Engine (AI-12)
-- PostgreSQL Schema (DAT-01..DAT-08, ANL-01..ANL-07, INS-01..INS-08)

CREATE TABLE IF NOT EXISTS batches (
    batch_id TEXT PRIMARY KEY,
    source_version TEXT NOT NULL,
    load_mode TEXT NOT NULL DEFAULT 'snapshot',
    cutoff_time TEXT,
    extraction_time TEXT,
    import_time TEXT NOT NULL,
    is_stale BOOLEAN NOT NULL DEFAULT FALSE,
    coverage_json JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS items (
    record_id TEXT PRIMARY KEY,
    case_id TEXT NOT NULL DEFAULT 'unknown',
    customer_id TEXT NOT NULL DEFAULT 'unknown',
    channel TEXT NOT NULL DEFAULT 'unknown',
    site TEXT NOT NULL DEFAULT 'unknown',
    product_id TEXT NOT NULL DEFAULT 'unknown',
    event_time TEXT NOT NULL DEFAULT 'unknown',
    author_role TEXT NOT NULL DEFAULT 'unknown',
    attribution_type TEXT NOT NULL DEFAULT 'customer_report',
    rating DOUBLE PRECISION,
    batch_id TEXT NOT NULL,
    source_version TEXT NOT NULL DEFAULT '',
    taxonomy_version TEXT NOT NULL DEFAULT 'tax-v1.1.0-b2b',
    model_version TEXT NOT NULL DEFAULT 'lexicon-baseline',
    label_stage TEXT NOT NULL DEFAULT 'draft',
    needs_review BOOLEAN NOT NULL DEFAULT FALSE,
    uncertainty_reason TEXT NOT NULL DEFAULT '',
    priority_flag BOOLEAN NOT NULL DEFAULT FALSE,
    priority_keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
    full_text TEXT NOT NULL DEFAULT '',
    passage_anchor TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_items_channel ON items(channel);
CREATE INDEX IF NOT EXISTS idx_items_site ON items(site);
CREATE INDEX IF NOT EXISTS idx_items_product ON items(product_id);
CREATE INDEX IF NOT EXISTS idx_items_priority ON items(priority_flag);
CREATE INDEX IF NOT EXISTS idx_items_needs_review ON items(needs_review);

CREATE TABLE IF NOT EXISTS labels (
    id BIGSERIAL PRIMARY KEY,
    record_id TEXT NOT NULL REFERENCES items(record_id) ON DELETE CASCADE,
    theme_id TEXT NOT NULL,
    theme_label TEXT NOT NULL,
    sentiment TEXT NOT NULL,
    evidence_span TEXT NOT NULL DEFAULT '',
    span_start INTEGER NOT NULL DEFAULT 0,
    span_end INTEGER NOT NULL DEFAULT 0,
    confidence DOUBLE PRECISION NOT NULL DEFAULT 0.7,
    label_stage TEXT NOT NULL DEFAULT 'draft',
    taxonomy_version TEXT NOT NULL DEFAULT 'tax-v1.1.0-b2b',
    model_version TEXT NOT NULL DEFAULT 'lexicon-baseline'
);

CREATE INDEX IF NOT EXISTS idx_labels_record ON labels(record_id);
CREATE INDEX IF NOT EXISTS idx_labels_theme ON labels(theme_id);
CREATE INDEX IF NOT EXISTS idx_labels_sentiment ON labels(sentiment);

CREATE TABLE IF NOT EXISTS snapshots (
    snapshot_id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    payload_json JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS reviewer_corrections (
    id BIGSERIAL PRIMARY KEY,
    record_id TEXT NOT NULL REFERENCES items(record_id) ON DELETE CASCADE,
    reviewer TEXT NOT NULL,
    old_theme TEXT NOT NULL,
    new_theme TEXT NOT NULL,
    old_sentiment TEXT NOT NULL,
    new_sentiment TEXT NOT NULL,
    reason TEXT NOT NULL,
    label_stage TEXT NOT NULL DEFAULT 'reviewed',
    auto_retrain_blocked BOOLEAN NOT NULL DEFAULT TRUE,
    corrected_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS report_registry (
    report_id TEXT PRIMARY KEY,
    snapshot_id TEXT NOT NULL,
    policy_version TEXT NOT NULL DEFAULT 'policy-v1.0.0',
    status TEXT NOT NULL DEFAULT 'draft',
    named_owner TEXT,
    decision_reason TEXT NOT NULL DEFAULT '',
    bundle_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TEXT NOT NULL,
    history_json JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS action_register (
    action_id TEXT PRIMARY KEY,
    theme_id TEXT NOT NULL,
    title TEXT NOT NULL,
    evidence_record_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    owner TEXT NOT NULL,
    review_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'proposed',
    internal_only BOOLEAN NOT NULL DEFAULT TRUE,
    external_customer_messaging BOOLEAN NOT NULL DEFAULT FALSE,
    outcome_evidence TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quarantine_items (
    id BIGSERIAL PRIMARY KEY,
    source_file TEXT NOT NULL,
    record_id TEXT NOT NULL DEFAULT 'MISSING',
    reason TEXT NOT NULL,
    raw_preview TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
