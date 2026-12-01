use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::PgPool;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub http: reqwest::Client,
    pub ai_engine_url: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct RolePolicy {
    pub label: &'static str,
    pub allowed_channels: Option<Vec<&'static str>>,
    pub can_review: bool,
    pub can_approve_reports: bool,
    pub can_manage_actions: bool,
    pub can_run_intake: bool,
}

pub fn get_role_policy(role: &str) -> RolePolicy {
    match role {
        "viewer" => RolePolicy {
            label: "Restricted Viewer (Service Only)",
            allowed_channels: Some(vec!["ticket", "service_sheet", "portal"]),
            can_review: false,
            can_approve_reports: false,
            can_manage_actions: false,
            can_run_intake: false,
        },
        "reviewer" => RolePolicy {
            label: "Staff Reviewer (Sales & Service)",
            allowed_channels: None,
            can_review: true,
            can_approve_reports: false,
            can_manage_actions: true,
            can_run_intake: false,
        },
        _ => RolePolicy {
            label: "Admin / VoC Lead",
            allowed_channels: None,
            can_review: true,
            can_approve_reports: true,
            can_manage_actions: true,
            can_run_intake: true,
        },
    }
}

#[derive(Debug, Deserialize)]
pub struct OverviewQuery {
    pub channel: Option<String>,
    pub site: Option<String>,
    pub product_id: Option<String>,
    pub period: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ExplorerQuery {
    pub channel: Option<String>,
    pub site: Option<String>,
    pub product_id: Option<String>,
    pub theme_id: Option<String>,
    pub sentiment: Option<String>,
    pub period: Option<String>,
    pub priority_only: Option<String>,
    pub q: Option<String>,
    pub page: Option<i64>,
    pub page_size: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct ReviewQueueQuery {
    pub mode: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct ReviewDecisionRequest {
    pub record_id: String,
    pub decision: String,
    pub reviewer: String,
    pub new_theme_id: Option<String>,
    pub new_sentiment: Option<String>,
    pub reason: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ReportTransitionRequest {
    pub status: String,
    pub named_owner: String,
    pub reason: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreateActionRequest {
    pub theme_id: Option<String>,
    pub proposal: String,
    pub owner: Option<String>,
    pub evidence_record_id: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateActionRequest {
    pub decision: String,
    pub outcome_note: Option<String>,
}

#[derive(Debug, Deserialize, Serialize)]
pub struct AiAnalyzeRequest {
    pub text: String,
    pub provider_id: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ExclusionRule {
    pub code: &'static str,
    pub title: &'static str,
    pub enforced: bool,
}

pub fn exclusions() -> Vec<ExclusionRule> {
    vec![
        ExclusionRule { code: "EX-01", title: "Không xử lý ghi âm cuộc gọi trực tiếp (No Live Calls)", enforced: true },
        ExclusionRule { code: "EX-02", title: "Không tự động nhắn tin/phản hồi khách hàng", enforced: true },
        ExclusionRule { code: "EX-03", title: "Không ghi ngược dữ liệu vào CRM (No CRM Writeback)", enforced: true },
        ExclusionRule { code: "EX-04", title: "Không tự kết luận nguyên nhân gốc rễ (No Root-Cause)", enforced: true },
        ExclusionRule { code: "EX-05", title: "Không tư vấn kỹ thuật thiết bị công nghiệp", enforced: true },
        ExclusionRule { code: "EX-06", title: "Không chấm điểm / đánh giá KPI nhân viên", enforced: true },
    ]
}

pub fn json_error(status: axum::http::StatusCode, msg: &str) -> (axum::http::StatusCode, axum::Json<Value>) {
    (status, axum::Json(serde_json::json!({ "error": msg })))
}
