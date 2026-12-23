export type RoleType = "analyst" | "reviewer" | "administrator";

export type ViewType =
  | "overview"
  | "explorer"
  | "themes"
  | "review"
  | "priority"
  | "intake"
  | "reports"
  | "governance"
  | "copilot"
  | "live";

export interface AspectPrediction {
  theme_id: string;
  theme_label: string;
  sentiment: "positive" | "negative" | "mixed" | "neutral" | string;
  evidence_span: string;
  span_start: number;
  span_end: number;
  confidence: number | null;
}

export interface FeedbackItem {
  record_id: string;
  case_id: string;
  customer_id: string;
  channel: string;
  site: string;
  product_id: string;
  event_time: string;
  author_role: string;
  attribution_type: string;
  label_stage: string;
  /** Sent back when saving labels, so the server can refuse to overwrite somebody else's change. */
  label_version?: string;
  needs_review: boolean;
  uncertainty_reason: string;
  priority_flag: boolean;
  priority_keywords: string[] | string;
  aspects: AspectPrediction[];
  text_preview?: string;
  full_text: string;
  passage_anchor?: string;
  /** The action that handles this feedback, or null when nobody was assigned yet. */
  handling?: ItemHandling | null;
}

export interface ItemHandling {
  action_id: number;
  state: "open" | "done";
  status: string;
  owner: string;
  due_date: string;
}

export interface MonthStats {
  period: string;
  items: number;
  negative: number;
  negative_pct: number;
}

export interface ThemeMetric {
  theme_id: string;
  theme_label: string;
  item_count: number | null;
  case_count: number | null;
  customer_count?: number | null;
  item_share_pct: number | null;
  /** null when the theme is suppressed (SEC 04: fewer than 5 customers) */
  sentiment_breakdown: Record<string, number> | null;
  suppressed?: boolean;
}

export interface ActionReviewSummary {
  open_actions: number;
  deferred_actions: number;
  overdue_review: number;
  due_soon_review: number;
  overdue_ids: number[];
  due_soon_days: number;
  as_of: string;
}

export interface OverviewData {
  role: string;
  action_review?: ActionReviewSummary;
  batch_meta: {
    batch_id: string;
    source_version: string;
    taxonomy_version: string;
    model_version: string;
  };
  units: {
    item_count: number;
    known_case_count: number;
    known_customer_count: number;
    needs_review_items: number;
    unreviewed_items?: number;
    priority_flagged_items: number;
    priority_unassigned_items?: number;
    reviewed_items: number;
    reviewed_coverage_pct: number;
    unknown_event_time_items: number;
    total_aspect_labels?: number;
    spam_items?: number;
  };
  survey_nps: {
    available: boolean;
    valid_responses: number;
    promoters: number;
    passives: number;
    detractors: number;
    nps_score: number | null;
  };
  sentiment_overview: Record<string, number>;
  aspect_sentiment_overview?: Record<string, number>;
  channel_counts: Record<string, number>;
  theme_metrics: ThemeMetric[];
  regional_sentiment: Array<{
    site: string;
    mode?: string;
    total: number;
    positive: number;
    neutral: number;
    mixed: number;
    negative: number;
  }>;
  trend_series: Array<{ date: string; items: number; positive: number; negative: number }>;
  month_comparison?: { current: MonthStats; previous: MonthStats; change_points: number; low_sample: boolean } | null;
  evaluation: {
    at01_theme_macro_f1?: number;
    at01_per_theme_f1?: Record<string, number>;
    at03_safety_recall?: number;
  };
  filter_options: {
    periods?: string[];
    channels: string[];
    sites: string[];
    products: string[];
  };
}

export interface AIProviderInfo {
  id: string;
  name: string;
  type: string;
  available: boolean;
  model_version?: string;
  description: string;
}
