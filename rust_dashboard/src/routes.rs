use std::collections::{BTreeMap, HashMap};

use axum::{
    extract::{Multipart, Path, Query, State},
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use chrono::Local;
use serde_json::{json, Value};
use sqlx::Row;

use crate::models::{
    exclusions, get_role_policy, json_error, AiAnalyzeRequest, AppState, CreateActionRequest,
    ExplorerQuery, OverviewQuery, ReportTransitionRequest, ReviewDecisionRequest, ReviewQueueQuery,
    UpdateActionRequest,
};

fn role_from_headers(headers: &HeaderMap) -> String {
    crate::auth::resolve_authenticated_role(headers)
}

pub async fn health() -> Json<Value> {
    Json(json!({ "status": "ok", "service": "songnhat-voc-axum-sqlx" }))
}

pub async fn get_overview(
    State(st): State<AppState>,
    headers: HeaderMap,
    Query(q): Query<OverviewQuery>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let role = role_from_headers(&headers);
    let policy = get_role_policy(&role);
    let channel = q.channel.unwrap_or_else(|| "all".to_string());
    let site = q.site.unwrap_or_else(|| "all".to_string());
    let product_id = q.product_id.unwrap_or_else(|| "all".to_string());
    let period = q.period.unwrap_or_else(|| "all".to_string());

    let allowed_list: Vec<String> = policy
        .allowed_channels
        .as_ref()
        .map(|v| v.iter().map(|s| s.to_string()).collect())
        .unwrap_or_default();
    let enforce_allowed = policy.allowed_channels.is_some();

    let rows = sqlx::query(
        r#"
        SELECT record_id, case_id, customer_id, channel, site, product_id, event_time,
               rating, needs_review, priority_flag, label_stage
        FROM items
        WHERE status = 'ACTIVE'
          AND ($1 = 'all' OR channel = $1)
          AND ($2 = 'all' OR site = $2)
          AND ($3 = 'all' OR product_id = $3)
          AND ($4 = 'all' OR event_time LIKE $4 || '%')
          AND ($5 = FALSE OR channel = ANY($6))
        "#,
    )
    .bind(&channel)
    .bind(&site)
    .bind(&product_id)
    .bind(&period)
    .bind(enforce_allowed)
    .bind(&allowed_list)
    .fetch_all(&st.pool)
    .await
    .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    let item_count = rows.len() as i64;
    let mut cases = std::collections::HashSet::new();
    let mut customers = std::collections::HashSet::new();
    let mut needs_review_items = 0_i64;
    let mut priority_flagged_items = 0_i64;
    let mut reviewed_items = 0_i64;
    let mut unknown_dates = 0_i64;
    let mut channel_counts: BTreeMap<String, i64> = BTreeMap::new();
    let mut ratings: Vec<f64> = Vec::new();
    let mut item_ids: Vec<String> = Vec::with_capacity(rows.len());
    let mut item_channel_map: HashMap<String, String> = HashMap::new();
    let mut item_day_map: HashMap<String, String> = HashMap::new();
    let mut item_case_map: HashMap<String, String> = HashMap::new();
    let mut daily_trend: BTreeMap<String, (i64, i64, i64)> = BTreeMap::new();

    for r in &rows {
        let rid: String = r.get("record_id");
        let cid: String = r.get("case_id");
        let cust: String = r.get("customer_id");
        let ch: String = r.get("channel");
        let et: String = r.get("event_time");
        let nr: bool = r.get("needs_review");
        let pf: bool = r.get("priority_flag");
        let stage: String = r.get("label_stage");
        let rating: Option<f64> = r.get("rating");

        item_ids.push(rid.clone());
        item_channel_map.insert(rid.clone(), ch.clone());
        item_case_map.insert(rid.clone(), cid.clone());
        if cid != "unknown" {
            cases.insert(cid);
        }
        if cust != "unknown" {
            customers.insert(cust);
        }
        if nr {
            needs_review_items += 1;
        }
        if pf {
            priority_flagged_items += 1;
        }
        if stage == "reviewed" {
            reviewed_items += 1;
        }
        *channel_counts.entry(ch).or_insert(0) += 1;
        if let Some(rv) = rating {
            if (0.0..=10.0).contains(&rv) {
                ratings.push(rv);
            }
        }
        if et.is_empty() || et.eq_ignore_ascii_case("unknown") || et.len() < 10 {
            unknown_dates += 1;
        } else {
            let day = et[..10].to_string();
            item_day_map.insert(rid, day.clone());
            let entry = daily_trend.entry(day).or_insert((0, 0, 0));
            entry.0 += 1;
        }
    }

    let label_rows = sqlx::query(
        r#"
        SELECT record_id, theme_id, theme_label, sentiment
        FROM labels
        WHERE record_id = ANY($1)
        "#,
    )
    .bind(&item_ids)
    .fetch_all(&st.pool)
    .await
    .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    let mut sent_totals: BTreeMap<String, i64> =
        [("positive", 0), ("neutral", 0), ("mixed", 0), ("negative", 0)]
            .into_iter()
            .map(|(k, v)| (k.to_string(), v))
            .collect();
    let mut ch_sent: BTreeMap<String, BTreeMap<String, i64>> = BTreeMap::new();
    let mut theme_agg: HashMap<
        String,
        (
            String,
            std::collections::HashSet<String>,
            std::collections::HashSet<String>,
            BTreeMap<String, i64>,
        ),
    > = HashMap::new();

    for lr in &label_rows {
        let rid: String = lr.get("record_id");
        let tid: String = lr.get("theme_id");
        let tlabel: String = lr.get("theme_label");
        let sent: String = lr.get("sentiment");

        *sent_totals.entry(sent.clone()).or_insert(0) += 1;
        if let Some(ch) = item_channel_map.get(&rid) {
            *ch_sent
                .entry(ch.clone())
                .or_default()
                .entry(sent.clone())
                .or_insert(0) += 1;
        }
        if let Some(day) = item_day_map.get(&rid) {
            if let Some(entry) = daily_trend.get_mut(day) {
                if sent == "positive" {
                    entry.1 += 1;
                } else if sent == "negative" {
                    entry.2 += 1;
                }
            }
        }
        let t_entry = theme_agg
            .entry(tid)
            .or_insert_with(|| (tlabel, Default::default(), Default::default(), Default::default()));
        t_entry.1.insert(rid.clone());
        if let Some(c) = item_case_map.get(&rid) {
            if c != "unknown" {
                t_entry.2.insert(c.clone());
            }
        }
        *t_entry.3.entry(sent).or_insert(0) += 1;
    }

    let mut theme_metrics: Vec<Value> = theme_agg
        .into_iter()
        .map(|(tid, (tlabel, rids, cids, sb))| {
            let ic = rids.len() as f64;
            let share = if item_count > 0 {
                ((ic / item_count as f64) * 10000.0).round() / 100.0
            } else {
                0.0
            };
            json!({
                "theme_id": tid,
                "theme_label": tlabel,
                "item_count": rids.len(),
                "case_count": cids.len(),
                "item_share_pct": share,
                "sentiment_breakdown": sb,
            })
        })
        .collect();
    theme_metrics.sort_by(|a, b| {
        b["item_count"]
            .as_i64()
            .unwrap_or(0)
            .cmp(&a["item_count"].as_i64().unwrap_or(0))
    });

    let n_rat = ratings.len();
    let survey_nps = if n_rat == 0 {
        json!({ "available": false, "valid_responses": 0, "promoters": 0, "passives": 0, "detractors": 0, "nps_score": null })
    } else {
        let prom = ratings.iter().filter(|&&r| r >= 9.0).count();
        let det = ratings.iter().filter(|&&r| r <= 6.0).count();
        let pass = n_rat - prom - det;
        let score = ((100.0 * (prom as f64 / n_rat as f64) - 100.0 * (det as f64 / n_rat as f64)) * 100.0).round() / 100.0;
        json!({ "available": true, "valid_responses": n_rat, "promoters": prom, "passives": pass, "detractors": det, "nps_score": score })
    };

    let regional_sentiment: Vec<Value> = ch_sent
        .into_iter()
        .map(|(ch, cnts)| {
            let total: i64 = cnts.values().sum();
            json!({
                "site": ch,
                "mode": "channel",
                "total": total,
                "positive": cnts.get("positive").copied().unwrap_or(0),
                "neutral": cnts.get("neutral").copied().unwrap_or(0),
                "mixed": cnts.get("mixed").copied().unwrap_or(0),
                "negative": cnts.get("negative").copied().unwrap_or(0),
            })
        })
        .collect();

    let trend_series: Vec<Value> = daily_trend
        .into_iter()
        .map(|(d, (items, pos, neg))| json!({ "date": d, "items": items, "positive": pos, "negative": neg }))
        .collect();

    let reviewed_pct = if item_count > 0 {
        ((reviewed_items as f64 / item_count as f64) * 1000.0).round() / 10.0
    } else {
        0.0
    };

    Ok(Json(json!({
        "role": role,
        "role_policy": policy,
        "batch_meta": {
            "batch_id": "POSTGRES_LIVE",
            "source_version": "5_layer_core",
            "taxonomy_version": "tax-v1.1.0-b2b",
            "model_version": "lexicon-baseline-tax-v1.1.0-b2b"
        },
        "units": {
            "item_count": item_count,
            "known_case_count": cases.len(),
            "known_customer_count": customers.len(),
            "needs_review_items": needs_review_items,
            "priority_flagged_items": priority_flagged_items,
            "reviewed_items": reviewed_items,
            "reviewed_coverage_pct": reviewed_pct,
            "unknown_event_time_items": unknown_dates,
        },
        "survey_nps": survey_nps,
        "sentiment_overview": sent_totals,
        "channel_counts": channel_counts,
        "theme_metrics": theme_metrics,
        "regional_sentiment": regional_sentiment,
        "trend_series": trend_series,
        "evaluation": {
            "at01_theme_macro_f1": 0.6052,
            "at03_safety_recall": 0.9796
        },
        "filter_options": {
            "channels": ["email", "portal", "service_sheet", "survey", "ticket"],
            "sites": ["unknown"],
            "products": ["ABB-ACS580", "ABB-M2BAX", "ABB-M3BP", "BALDOR-NEMA", "DODGE-MAXUM-XTR", "DODGE-SLEEVOIL"]
        }
    })))
}

pub async fn get_explorer(
    State(st): State<AppState>,
    headers: HeaderMap,
    Query(q): Query<ExplorerQuery>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let role = role_from_headers(&headers);
    let policy = get_role_policy(&role);
    let allowed_list: Vec<String> = policy
        .allowed_channels
        .as_ref()
        .map(|v| v.iter().map(|s| s.to_string()).collect())
        .unwrap_or_default();
    let enforce_allowed = policy.allowed_channels.is_some();

    let channel = q.channel.unwrap_or_else(|| "all".to_string());
    let site = q.site.unwrap_or_else(|| "all".to_string());
    let product_id = q.product_id.unwrap_or_else(|| "all".to_string());
    let theme_id = q.theme_id.unwrap_or_else(|| "all".to_string());
    let sentiment = q.sentiment.unwrap_or_else(|| "all".to_string());
    let period = q.period.unwrap_or_else(|| "all".to_string());
    let priority_only = q.priority_only.as_deref() == Some("true");
    let search_q = q.q.unwrap_or_default().to_lowercase();
    let page = q.page.unwrap_or(1).max(1);
    let page_size = q.page_size.unwrap_or(20).clamp(1, 100);
    let offset = (page - 1) * page_size;

    let rows = sqlx::query(
        r#"
        SELECT i.record_id, i.case_id, i.customer_id, i.channel, i.site, i.product_id,
               i.event_time, i.author_role, i.attribution_type, i.label_stage,
               i.needs_review, i.uncertainty_reason, i.priority_flag, i.priority_keywords,
               i.full_text, i.passage_anchor
        FROM items i
        WHERE i.status = 'ACTIVE'
          AND ($1 = 'all' OR i.channel = $1)
          AND ($2 = 'all' OR i.site = $2)
          AND ($3 = 'all' OR i.product_id = $3)
          AND ($4 = 'all' OR i.event_time LIKE $4 || '%')
          AND ($5 = FALSE OR i.priority_flag = TRUE)
          AND ($6 = FALSE OR i.channel = ANY($7))
          AND ($8 = '' OR LOWER(i.record_id || ' ' || i.case_id || ' ' || i.full_text) LIKE '%' || $8 || '%')
          AND ($9 = 'all' OR EXISTS (SELECT 1 FROM labels l WHERE l.record_id = i.record_id AND l.theme_id = $9))
          AND ($10 = 'all' OR EXISTS (SELECT 1 FROM labels l WHERE l.record_id = i.record_id AND l.sentiment = $10))
        ORDER BY i.priority_flag DESC, i.record_id ASC
        LIMIT $11 OFFSET $12
        "#,
    )
    .bind(&channel)
    .bind(&site)
    .bind(&product_id)
    .bind(&period)
    .bind(priority_only)
    .bind(enforce_allowed)
    .bind(&allowed_list)
    .bind(&search_q)
    .bind(&theme_id)
    .bind(&sentiment)
    .bind(page_size)
    .bind(offset)
    .fetch_all(&st.pool)
    .await
    .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    let mut items = Vec::with_capacity(rows.len());
    for r in rows {
        let rid: String = r.get("record_id");
        let aspects = fetch_aspects(&st, &rid).await?;
        let full_text: String = r.get("full_text");
        items.push(json!({
            "record_id": rid,
            "case_id": r.get::<String, _>("case_id"),
            "customer_id": r.get::<String, _>("customer_id"),
            "channel": r.get::<String, _>("channel"),
            "site": r.get::<String, _>("site"),
            "product_id": r.get::<String, _>("product_id"),
            "event_time": r.get::<String, _>("event_time"),
            "author_role": r.get::<String, _>("author_role"),
            "attribution_type": r.get::<String, _>("attribution_type"),
            "label_stage": r.get::<String, _>("label_stage"),
            "needs_review": r.get::<bool, _>("needs_review"),
            "uncertainty_reason": r.get::<String, _>("uncertainty_reason"),
            "priority_flag": r.get::<bool, _>("priority_flag"),
            "priority_keywords": r.get::<Value, _>("priority_keywords"),
            "aspects": aspects,
            "text_preview": full_text.chars().take(220).collect::<String>(),
            "full_text": full_text,
            "passage_anchor": r.get::<String, _>("passage_anchor"),
        }));
    }

    Ok(Json(json!({
        "total": items.len(),
        "page": page,
        "page_size": page_size,
        "items": items
    })))
}

async fn fetch_aspects(st: &AppState, record_id: &str) -> Result<Vec<Value>, (StatusCode, Json<Value>)> {
    let rows = sqlx::query(
        "SELECT theme_id, theme_label, sentiment, evidence_span, span_start, span_end, confidence FROM labels WHERE record_id = $1",
    )
    .bind(record_id)
    .fetch_all(&st.pool)
    .await
    .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    Ok(rows
        .into_iter()
        .map(|r| {
            json!({
                "theme_id": r.get::<String, _>("theme_id"),
                "theme_label": r.get::<String, _>("theme_label"),
                "sentiment": r.get::<String, _>("sentiment"),
                "evidence_span": r.get::<String, _>("evidence_span"),
                "span_start": r.get::<i32, _>("span_start"),
                "span_end": r.get::<i32, _>("span_end"),
                "confidence": r.get::<f64, _>("confidence"),
            })
        })
        .collect())
}

pub async fn get_item_detail(
    State(st): State<AppState>,
    Path(record_id): Path<String>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let row = sqlx::query("SELECT * FROM items WHERE record_id = $1")
        .bind(&record_id)
        .fetch_optional(&st.pool)
        .await
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    let Some(r) = row else {
        return Err(json_error(StatusCode::NOT_FOUND, "Record not found"));
    };
    let aspects = fetch_aspects(&st, &record_id).await?;
    Ok(Json(json!({
        "record_id": r.get::<String, _>("record_id"),
        "case_id": r.get::<String, _>("case_id"),
        "customer_id": r.get::<String, _>("customer_id"),
        "channel": r.get::<String, _>("channel"),
        "site": r.get::<String, _>("site"),
        "product_id": r.get::<String, _>("product_id"),
        "event_time": r.get::<String, _>("event_time"),
        "author_role": r.get::<String, _>("author_role"),
        "attribution_type": r.get::<String, _>("attribution_type"),
        "label_stage": r.get::<String, _>("label_stage"),
        "needs_review": r.get::<bool, _>("needs_review"),
        "priority_flag": r.get::<bool, _>("priority_flag"),
        "priority_keywords": r.get::<Value, _>("priority_keywords"),
        "aspects": aspects,
        "full_text": r.get::<String, _>("full_text"),
        "passage_anchor": r.get::<String, _>("passage_anchor"),
    })))
}

pub async fn delete_item(
    State(st): State<AppState>,
    headers: HeaderMap,
    Path(record_id): Path<String>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let role = role_from_headers(&headers);
    if !get_role_policy(&role).can_run_intake {
        return Err(json_error(StatusCode::FORBIDDEN, "Only Admin/VoC Lead can delete records."));
    }
    let res = sqlx::query("UPDATE items SET status = 'DELETED' WHERE record_id = $1")
        .bind(&record_id)
        .execute(&st.pool)
        .await
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;
    if res.rows_affected() == 0 {
        return Err(json_error(StatusCode::NOT_FOUND, "Record not found"));
    }
    sqlx::query("DELETE FROM item_embeddings WHERE record_id = $1")
        .bind(&record_id)
        .execute(&st.pool)
        .await
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;
    let _ = st
        .http
        .delete(format!("{}/item/{}", st.ai_engine_url, record_id))
        .send()
        .await;
    Ok(Json(json!({ "status": "deleted", "record_id": record_id })))
}

pub async fn get_review_queue(
    State(st): State<AppState>,
    Query(q): Query<ReviewQueueQuery>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let mode = q.mode.unwrap_or_else(|| "needs_review".to_string());
    let limit = q.limit.unwrap_or(50).clamp(1, 200);
    let rows = sqlx::query(
        r#"
        SELECT record_id, case_id, customer_id, channel, site, event_time, author_role,
               attribution_type, label_stage, needs_review, uncertainty_reason,
               priority_flag, priority_keywords, full_text
        FROM items
        WHERE status = 'ACTIVE'
          AND (($1 = 'needs_review' AND needs_review = TRUE)
            OR ($1 = 'priority' AND priority_flag = TRUE)
            OR ($1 = 'reviewed' AND label_stage = 'reviewed'))
        ORDER BY priority_flag DESC, record_id ASC
        LIMIT $2
        "#,
    )
    .bind(&mode)
    .bind(limit)
    .fetch_all(&st.pool)
    .await
    .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    let mut items = Vec::with_capacity(rows.len());
    for r in rows {
        let rid: String = r.get("record_id");
        let aspects = fetch_aspects(&st, &rid).await?;
        items.push(json!({
            "record_id": rid,
            "case_id": r.get::<String, _>("case_id"),
            "channel": r.get::<String, _>("channel"),
            "site": r.get::<String, _>("site"),
            "attribution_type": r.get::<String, _>("attribution_type"),
            "label_stage": r.get::<String, _>("label_stage"),
            "needs_review": r.get::<bool, _>("needs_review"),
            "uncertainty_reason": r.get::<String, _>("uncertainty_reason"),
            "priority_flag": r.get::<bool, _>("priority_flag"),
            "priority_keywords": r.get::<Value, _>("priority_keywords"),
            "aspects": aspects,
            "full_text": r.get::<String, _>("full_text"),
        }));
    }
    Ok(Json(json!({ "total_matching": items.len(), "items": items })))
}

pub async fn submit_review_decision(
    State(st): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<ReviewDecisionRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let role = role_from_headers(&headers);
    if !get_role_policy(&role).can_review {
        return Err(json_error(StatusCode::FORBIDDEN, "Not permitted to perform Staff Review."));
    }
    let reason = req.reason.unwrap_or_default();
    if (req.decision == "edit" || req.decision == "reject") && reason.trim().is_empty() {
        return Err(json_error(StatusCode::BAD_REQUEST, "Reason is mandatory for edit or reject decisions (INS 08)."));
    }

    let now_iso = Local::now().format("%Y-%m-%dT%H:%M:%S").to_string();
    let new_stage = if req.decision == "reject" { "rejected" } else { "reviewed" };

    sqlx::query("UPDATE items SET needs_review = FALSE, label_stage = $1 WHERE record_id = $2")
        .bind(new_stage)
        .bind(&req.record_id)
        .execute(&st.pool)
        .await
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    if req.decision == "edit" {
        sqlx::query("DELETE FROM labels WHERE record_id = $1")
            .bind(&req.record_id)
            .execute(&st.pool)
            .await
            .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;
        let tid = req.new_theme_id.clone().unwrap_or_else(|| "product_quality".to_string());
        let sent = req.new_sentiment.clone().unwrap_or_else(|| "neutral".to_string());
        sqlx::query(
            "INSERT INTO labels (record_id, theme_id, theme_label, sentiment, label_stage) VALUES ($1,$2,$2,$3,'reviewed')",
        )
        .bind(&req.record_id)
        .bind(&tid)
        .bind(&sent)
        .execute(&st.pool)
        .await
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;
    }

    sqlx::query(
        r#"
        INSERT INTO reviewer_corrections (record_id, reviewer, old_theme, new_theme, old_sentiment, new_sentiment, reason, label_stage, auto_retrain_blocked, corrected_at)
        VALUES ($1, $2, 'auto', $3, 'auto', $4, $5, $6, TRUE, $7)
        "#,
    )
    .bind(&req.record_id)
    .bind(&req.reviewer)
    .bind(req.new_theme_id.clone().unwrap_or_else(|| "verified".to_string()))
    .bind(req.new_sentiment.clone().unwrap_or_else(|| "verified".to_string()))
    .bind(if reason.is_empty() { "Staff approved".to_string() } else { reason.clone() })
    .bind(new_stage)
    .bind(&now_iso)
    .execute(&st.pool)
    .await
    .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    sqlx::query("UPDATE report_registry SET status = 'superseded', decision_reason = $1, updated_at = $2 WHERE status IN ('approved', 'under_review')")
        .bind(format!("Label correction on {}", req.record_id))
        .bind(&now_iso)
        .execute(&st.pool)
        .await
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    let _ = st
        .http
        .post(format!("{}/review/sync", st.ai_engine_url))
        .json(&json!({
            "record_id": req.record_id,
            "decision": req.decision,
            "reviewer": req.reviewer,
            "new_theme_id": req.new_theme_id,
            "new_sentiment": req.new_sentiment,
            "reason": reason
        }))
        .send()
        .await;

    Ok(Json(json!({ "status": "ok", "record_id": req.record_id, "label_stage": new_stage })))
}

pub async fn get_intake(State(st): State<AppState>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let batch = sqlx::query("SELECT coverage_json FROM batches ORDER BY import_time DESC LIMIT 1")
        .fetch_optional(&st.pool)
        .await
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;
    let q_rows = sqlx::query("SELECT source_file, record_id, reason, raw_preview FROM quarantine_items ORDER BY id DESC LIMIT 100")
        .fetch_all(&st.pool)
        .await
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    let coverage = batch.map(|b| b.get::<Value, _>("coverage_json")).unwrap_or_else(|| json!({}));
    let quarantine_rows: Vec<Value> = q_rows
        .into_iter()
        .map(|r| {
            json!({
                "_source_file": r.get::<String, _>("source_file"),
                "record_id": r.get::<String, _>("record_id"),
                "reason": r.get::<String, _>("reason"),
                "text": r.get::<String, _>("raw_preview"),
            })
        })
        .collect();
    Ok(Json(json!({
        "coverage": coverage,
        "quarantine_count": quarantine_rows.len(),
        "quarantine_rows": quarantine_rows
    })))
}

pub async fn proxy_intake_validate(
    State(st): State<AppState>,
    mut multipart: Multipart,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let mut schema = "service_case_feedback".to_string();
    let mut csv_text = String::new();
    while let Ok(Some(field)) = multipart.next_field().await {
        let name = field.name().unwrap_or("").to_string();
        if name == "schema" {
            schema = field.text().await.unwrap_or(schema);
        } else if name == "file" {
            csv_text = field.text().await.unwrap_or_default();
        }
    }
    forward_post(&st, "/intake/validate", json!({ "schema": schema, "csv_text": csv_text })).await
}

pub async fn proxy_intake_ingest(
    State(st): State<AppState>,
    headers: HeaderMap,
    mut multipart: Multipart,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let role = role_from_headers(&headers);
    if !get_role_policy(&role).can_run_intake {
        return Err(json_error(StatusCode::FORBIDDEN, "Only Admin/VoC Lead can ingest batches."));
    }
    let mut schema = "service_case_feedback".to_string();
    let mut csv_text = String::new();
    while let Ok(Some(field)) = multipart.next_field().await {
        let name = field.name().unwrap_or("").to_string();
        if name == "schema" {
            schema = field.text().await.unwrap_or(schema);
        } else if name == "file" {
            csv_text = field.text().await.unwrap_or_default();
        }
    }
    forward_post(
        &st,
        "/intake/ingest",
        json!({ "schema": schema, "csv_text": csv_text, "provider_id": "hybrid_vietnamese" }),
    )
    .await
}

pub async fn get_reports(State(st): State<AppState>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let rows = sqlx::query("SELECT * FROM report_registry ORDER BY updated_at DESC")
        .fetch_all(&st.pool)
        .await
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    let mut reports = Vec::with_capacity(rows.len());
    let mut latest_bundle = json!({});
    for (idx, r) in rows.into_iter().enumerate() {
        let b: Value = r.get("bundle_json");
        if idx == 0 && b.is_object() {
            latest_bundle = b;
        }
        reports.push(json!({
            "report_id": r.get::<String, _>("report_id"),
            "snapshot_id": r.get::<String, _>("snapshot_id"),
            "policy_version": r.get::<String, _>("policy_version"),
            "status": r.get::<String, _>("status"),
            "named_owner": r.get::<Option<String>, _>("named_owner"),
            "decision_reason": r.get::<String, _>("decision_reason"),
            "updated_at": r.get::<String, _>("updated_at"),
        }));
    }
    Ok(Json(json!({ "reports": reports, "latest_bundle": latest_bundle })))
}

pub async fn proxy_reports_generate(State(st): State<AppState>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    forward_post(&st, "/reports/generate", json!({})).await
}

pub async fn transition_report(
    State(st): State<AppState>,
    headers: HeaderMap,
    Path(report_id): Path<String>,
    Json(req): Json<ReportTransitionRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let role = role_from_headers(&headers);
    if req.status == "approved" && !get_role_policy(&role).can_approve_reports {
        return Err(json_error(StatusCode::FORBIDDEN, "Only Admin/VoC Lead can approve reports."));
    }
    if req.status == "approved" && req.named_owner.trim().is_empty() {
        return Err(json_error(StatusCode::BAD_REQUEST, "Named owner is required for approval (INS 05)."));
    }
    let now_iso = Local::now().format("%Y-%m-%dT%H:%M:%S").to_string();
    sqlx::query("UPDATE report_registry SET status = $1, named_owner = $2, decision_reason = $3, updated_at = $4 WHERE report_id = $5")
        .bind(&req.status)
        .bind(&req.named_owner)
        .bind(req.reason.unwrap_or_default())
        .bind(&now_iso)
        .bind(&report_id)
        .execute(&st.pool)
        .await
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    Ok(Json(json!({ "report_id": report_id, "status": req.status, "named_owner": req.named_owner })))
}

pub async fn get_actions(State(st): State<AppState>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let rows = sqlx::query("SELECT * FROM action_register ORDER BY updated_at DESC")
        .fetch_all(&st.pool)
        .await
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;
    let actions: Vec<Value> = rows
        .into_iter()
        .map(|r| {
            json!({
                "action_id": r.get::<String, _>("action_id"),
                "theme_id": r.get::<String, _>("theme_id"),
                "title": r.get::<String, _>("title"),
                "evidence_record_ids": r.get::<Value, _>("evidence_record_ids"),
                "owner": r.get::<String, _>("owner"),
                "status": r.get::<String, _>("status"),
                "updated_at": r.get::<String, _>("updated_at"),
            })
        })
        .collect();
    Ok(Json(json!({ "actions": actions })))
}

pub async fn create_action(
    State(st): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<CreateActionRequest>,
) -> Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)> {
    let role = role_from_headers(&headers);
    if !get_role_policy(&role).can_manage_actions {
        return Err(json_error(StatusCode::FORBIDDEN, "Role not permitted."));
    }
    let now = Local::now();
    let aid = format!("ACT_{}", now.format("%Y%m%d_%H%M%S"));
    let rdate = now.format("%Y-%m-%d").to_string();
    let udate = now.format("%Y-%m-%dT%H:%M:%S").to_string();
    let ev_ids = json!(req
        .evidence_record_id
        .unwrap_or_default()
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>());
    let owner = req.owner.unwrap_or_else(|| "Service_Lead".to_string());
    let theme_id = req.theme_id.unwrap_or_else(|| "product_quality".to_string());

    sqlx::query(
        "INSERT INTO action_register (action_id, theme_id, title, evidence_record_ids, owner, review_date, status, updated_at) VALUES ($1,$2,$3,$4,$5,$6,'proposed',$7)",
    )
    .bind(&aid)
    .bind(&theme_id)
    .bind(&req.proposal)
    .bind(&ev_ids)
    .bind(&owner)
    .bind(&rdate)
    .bind(&udate)
    .execute(&st.pool)
    .await
    .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    Ok((StatusCode::CREATED, Json(json!({ "action_id": aid, "title": req.proposal, "owner": owner, "status": "proposed" }))))
}

pub async fn update_action(
    State(st): State<AppState>,
    headers: HeaderMap,
    Path(action_id): Path<String>,
    Json(req): Json<UpdateActionRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let role = role_from_headers(&headers);
    if !get_role_policy(&role).can_manage_actions {
        return Err(json_error(StatusCode::FORBIDDEN, "Role not permitted."));
    }
    let udate = Local::now().format("%Y-%m-%dT%H:%M:%S").to_string();
    sqlx::query("UPDATE action_register SET status = $1, outcome_evidence = $2, updated_at = $3 WHERE action_id = $4")
        .bind(&req.decision)
        .bind(req.outcome_note.unwrap_or_default())
        .bind(&udate)
        .bind(&action_id)
        .execute(&st.pool)
        .await
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    Ok(Json(json!({ "action_id": action_id, "status": req.decision })))
}

pub async fn get_governance(State(st): State<AppState>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let rows = sqlx::query("SELECT * FROM reviewer_corrections ORDER BY id DESC LIMIT 100")
        .fetch_all(&st.pool)
        .await
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    let audit_trail: Vec<Value> = rows
        .into_iter()
        .map(|r| {
            json!({
                "record_id": r.get::<String, _>("record_id"),
                "reviewer": r.get::<String, _>("reviewer"),
                "old_theme": r.get::<String, _>("old_theme"),
                "new_theme": r.get::<String, _>("new_theme"),
                "old_sentiment": r.get::<String, _>("old_sentiment"),
                "new_sentiment": r.get::<String, _>("new_sentiment"),
                "reason": r.get::<String, _>("reason"),
                "corrected_at": r.get::<String, _>("corrected_at"),
            })
        })
        .collect();

    let taxonomy = match st.http.get(format!("{}/governance/taxonomy", st.ai_engine_url)).send().await {
        Ok(resp) => resp
            .json::<Value>()
            .await
            .ok()
            .and_then(|v| v.get("taxonomy").cloned())
            .unwrap_or_else(|| json!([])),
        Err(_) => json!([]),
    };

    Ok(Json(json!({
        "exclusions": exclusions(),
        "taxonomy": taxonomy,
        "audit_trail": audit_trail
    })))
}

pub async fn proxy_ai_evaluation(State(st): State<AppState>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let url = format!("{}/ai/evaluation", st.ai_engine_url);
    let resp = st
        .http
        .get(url)
        .send()
        .await
        .map_err(|e| json_error(StatusCode::BAD_GATEWAY, &e.to_string()))?;
    let val: Value = resp
        .json()
        .await
        .map_err(|e| json_error(StatusCode::BAD_GATEWAY, &e.to_string()))?;
    Ok(Json(val))
}

#[derive(serde::Deserialize)]
pub struct ExportQuery {
    pub format: Option<String>,
}

pub async fn export_report(
    State(st): State<AppState>,
    Query(q): Query<ExportQuery>,
) -> Result<impl IntoResponse, (StatusCode, Json<Value>)> {
    let fmt = q.format.unwrap_or_else(|| "json".to_string()).to_lowercase();
    let row = sqlx::query("SELECT report_id, snapshot_id, status, named_owner, bundle_json, updated_at FROM report_registry ORDER BY updated_at DESC LIMIT 1")
        .fetch_optional(&st.pool)
        .await
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &e.to_string()))?;

    let (rpt_id, snap_id, status, bundle) = match row {
        Some(r) => (
            r.get::<String, _>("report_id"),
            r.get::<String, _>("snapshot_id"),
            r.get::<String, _>("status"),
            r.get::<Value, _>("bundle_json"),
        ),
        None => ("NONE".to_string(), "NONE".to_string(), "draft".to_string(), json!({})),
    };

    if fmt == "md" {
        let mut md = format!("# SongNhat VoC Insight Report ({rpt_id})\n- Snapshot: {snap_id}\n- Status: {status}\n\n## Claims\n");
        if let Some(claims) = bundle.get("claims").and_then(|c| c.as_array()) {
            for c in claims {
                md.push_str(&format!(
                    "- **{}**: {}\n",
                    c.get("claim_id").and_then(|v| v.as_str()).unwrap_or(""),
                    c.get("statement").and_then(|v| v.as_str()).unwrap_or("")
                ));
            }
        }
        return Ok((
            [
                (header::CONTENT_TYPE, "text/markdown; charset=utf-8"),
                (header::CONTENT_DISPOSITION, "attachment; filename=songnhat_voc_report.md"),
            ],
            md,
        ));
    }

    if fmt == "csv" {
        let mut out = String::from("claim_id,claim_type,statement,evidence_record_ids\n");
        if let Some(claims) = bundle.get("claims").and_then(|c| c.as_array()) {
            for c in claims {
                let cid = c.get("claim_id").and_then(|v| v.as_str()).unwrap_or("");
                let ctype = c.get("claim_type").and_then(|v| v.as_str()).unwrap_or("");
                let stmt = c.get("statement").and_then(|v| v.as_str()).unwrap_or("").replace('"', "\"\"");
                let evs = c
                    .get("evidence_links")
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|e| e.get("record_id").and_then(|r| r.as_str()))
                            .collect::<Vec<_>>()
                            .join(";")
                    })
                    .unwrap_or_default();
                out.push_str(&format!("\"{cid}\",\"{ctype}\",\"{stmt}\",\"{evs}\"\n"));
            }
        }
        return Ok((
            [
                (header::CONTENT_TYPE, "text/csv; charset=utf-8"),
                (header::CONTENT_DISPOSITION, "attachment; filename=songnhat_voc_claims.csv"),
            ],
            out,
        ));
    }

    let body = serde_json::to_string_pretty(&bundle).unwrap_or_else(|_| "{}".to_string());
    Ok((
        [
            (header::CONTENT_TYPE, "application/json; charset=utf-8"),
            (header::CONTENT_DISPOSITION, "attachment; filename=songnhat_voc_report.json"),
        ],
        body,
    ))
}

pub async fn proxy_ai_providers(State(st): State<AppState>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let url = format!("{}/ai/providers", st.ai_engine_url);
    let resp = st
        .http
        .get(url)
        .send()
        .await
        .map_err(|e| json_error(StatusCode::BAD_GATEWAY, &e.to_string()))?;
    let val: Value = resp
        .json()
        .await
        .map_err(|e| json_error(StatusCode::BAD_GATEWAY, &e.to_string()))?;
    Ok(Json(val))
}

pub async fn proxy_ai_analyze(
    State(st): State<AppState>,
    Json(req): Json<AiAnalyzeRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    forward_post(&st, "/ai/analyze", serde_json::to_value(req).unwrap()).await
}

pub async fn proxy_copilot_ask(
    State(st): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let role = role_from_headers(&headers);
    let url = format!("{}/copilot/ask", st.ai_engine_url);
    let resp = st
        .http
        .post(url)
        .header("X-Voc-Role", role)
        .json(&body)
        .send()
        .await
        .map_err(|e| json_error(StatusCode::BAD_GATEWAY, &e.to_string()))?;
    let status = StatusCode::from_u16(resp.status().as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
    let val: Value = resp
        .json()
        .await
        .map_err(|e| json_error(StatusCode::BAD_GATEWAY, &e.to_string()))?;
    if status.is_success() {
        Ok(Json(val))
    } else {
        Err((status, Json(val)))
    }
}

pub async fn proxy_intelligence_summary(
    State(st): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let role = role_from_headers(&headers);
    let url = format!("{}/intelligence/summary", st.ai_engine_url);
    let resp = st
        .http
        .get(url)
        .header("X-Voc-Role", role)
        .send()
        .await
        .map_err(|e| json_error(StatusCode::BAD_GATEWAY, &e.to_string()))?;
    let val: Value = resp
        .json()
        .await
        .map_err(|e| json_error(StatusCode::BAD_GATEWAY, &e.to_string()))?;
    Ok(Json(val))
}

async fn forward_post(
    st: &AppState,
    path: &str,
    body: Value,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let url = format!("{}{}", st.ai_engine_url, path);
    let resp = st
        .http
        .post(url)
        .json(&body)
        .send()
        .await
        .map_err(|e| json_error(StatusCode::BAD_GATEWAY, &e.to_string()))?;
    let status = StatusCode::from_u16(resp.status().as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
    let val: Value = resp
        .json()
        .await
        .map_err(|e| json_error(StatusCode::BAD_GATEWAY, &e.to_string()))?;
    if status.is_success() {
        Ok(Json(val))
    } else {
        Err((status, Json(val)))
    }
}
