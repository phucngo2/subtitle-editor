use crate::config::github::{GITHUB_API, GITHUB_REPO};
use reqwest::header::{ACCEPT, USER_AGENT};

/// Returns the newest GitHub release version without the "v" prefix.
/// Runs in Rust so the webview makes no cross-origin request.
#[tauri::command]
pub async fn fetch_latest_version() -> Result<Option<String>, String> {
    latest_version(GITHUB_REPO, GITHUB_API).await
}

pub(crate) async fn latest_version(
    repo: Option<&str>,
    api_base: &str,
) -> Result<Option<String>, String> {
    let Some(repo) = repo.filter(|repo| !repo.is_empty()) else {
        return Ok(None);
    };
    let response = reqwest::Client::new()
        .get(format!("{api_base}/repos/{repo}/releases/latest"))
        .header(ACCEPT, "application/vnd.github+json")
        .header(USER_AGENT, "subtitle-editor")
        .send()
        .await
        .map_err(|error| error.to_string())?;
    if !response.status().is_success() {
        return Ok(None);
    }
    let data: serde_json::Value = response.json().await.map_err(|error| error.to_string())?;
    Ok(data["tag_name"]
        .as_str()
        .map(|tag| tag.trim_start_matches(['v', 'V']).to_string()))
}
