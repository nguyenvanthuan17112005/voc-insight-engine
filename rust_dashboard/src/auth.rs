use axum::http::{HeaderMap, StatusCode};
use chrono::Utc;
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::Sha256;
use std::env;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TokenClaims {
    pub sub: String,
    pub role: String,
    pub exp: i64,
}

fn auth_secret() -> Vec<u8> {
    env::var("VOC_AUTH_SECRET")
        .unwrap_or_else(|_| "songnhat-voc-ai12-hmac-secret-2026".to_string())
        .into_bytes()
}

pub fn sign_token(username: &str, role: &str) -> String {
    let exp = Utc::now().timestamp() + 86400;
    let payload = format!("{username}|{role}|{exp}");
    let mut mac = HmacSha256::new_from_slice(&auth_secret()).expect("HMAC key");
    mac.update(payload.as_bytes());
    let sig = hex::encode(mac.finalize().into_bytes());
    format!("{payload}|{sig}")
}

pub fn verify_token(token: &str) -> Option<TokenClaims> {
    let parts: Vec<&str> = token.split('|').collect();
    if parts.len() != 4 {
        return None;
    }
    let (sub, role, exp_str, sig_hex) = (parts[0], parts[1], parts[2], parts[3]);
    let exp: i64 = exp_str.parse().ok()?;
    if Utc::now().timestamp() > exp {
        return None;
    }
    let payload = format!("{sub}|{role}|{exp}");
    let mut mac = HmacSha256::new_from_slice(&auth_secret()).ok()?;
    mac.update(payload.as_bytes());
    let expected = hex::encode(mac.finalize().into_bytes());
    if expected == sig_hex {
        Some(TokenClaims {
            sub: sub.to_string(),
            role: role.to_string(),
            exp,
        })
    } else {
        None
    }
}

/// Never trust client-declared `X-Voc-Role` without a valid HMAC-signed Bearer token.
/// Unauthenticated requests default strictly to least-privilege `viewer`.
pub fn resolve_authenticated_role(headers: &HeaderMap) -> String {
    if let Some(auth_val) = headers.get("Authorization").and_then(|v| v.to_str().ok()) {
        if let Some(bearer) = auth_val.strip_prefix("Bearer ") {
            if let Some(claims) = verify_token(bearer.trim()) {
                return claims.role;
            }
        }
    }
    "viewer".to_string()
}

pub async fn login(
    axum::Json(req): axum::Json<LoginRequest>,
) -> Result<axum::Json<Value>, (StatusCode, axum::Json<Value>)> {
    let role = match req.username.trim().to_lowercase().as_str() {
        "admin" | "voc_lead" => "admin",
        "reviewer" | "staff" => "reviewer",
        "viewer" => "viewer",
        _ => {
            return Err((
                StatusCode::UNAUTHORIZED,
                axum::Json(json!({ "error": "Invalid user account" })),
            ))
        }
    };
    let token = sign_token(&req.username, role);
    Ok(axum::Json(json!({
        "token": token,
        "role": role,
        "username": req.username,
        "auth_mode": "hmac-sha256"
    })))
}
