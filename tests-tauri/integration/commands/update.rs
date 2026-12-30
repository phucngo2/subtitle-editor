use crate::commands::update::latest_version;
use mockito::Matcher;

const REPO: &str = "owner/repo";
const LATEST_PATH: &str = "/repos/owner/repo/releases/latest";

async fn version_for_body(status: usize, body: &str) -> Result<Option<String>, String> {
    let mut server = mockito::Server::new_async().await;
    server
        .mock("GET", LATEST_PATH)
        .match_header("accept", "application/vnd.github+json")
        .match_header("user-agent", "subtitle-editor")
        .with_status(status)
        .with_body(body)
        .create_async()
        .await;
    latest_version(Some(REPO), &server.url()).await
}

#[tokio::test]
async fn skips_request_when_repo_is_missing_or_empty() {
    assert_eq!(latest_version(None, "http://127.0.0.1:1").await, Ok(None));
    assert_eq!(
        latest_version(Some(""), "http://127.0.0.1:1").await,
        Ok(None)
    );
}

#[tokio::test]
async fn returns_tag_without_v_prefix() {
    let body = r#"{"tag_name":"v1.2.3"}"#;
    assert_eq!(
        version_for_body(200, body).await,
        Ok(Some("1.2.3".to_string()))
    );
}

#[tokio::test]
async fn strips_uppercase_prefix_and_keeps_plain_tags() {
    assert_eq!(
        version_for_body(200, r#"{"tag_name":"V2.0.0"}"#).await,
        Ok(Some("2.0.0".to_string()))
    );
    assert_eq!(
        version_for_body(200, r#"{"tag_name":"1.0"}"#).await,
        Ok(Some("1.0".to_string()))
    );
}

#[tokio::test]
async fn returns_none_for_non_success_status() {
    assert_eq!(
        version_for_body(404, r#"{"message":"Not Found"}"#).await,
        Ok(None)
    );
}

#[tokio::test]
async fn returns_none_when_tag_is_missing_or_not_a_string() {
    assert_eq!(version_for_body(200, r#"{"name":"x"}"#).await, Ok(None));
    assert_eq!(version_for_body(200, r#"{"tag_name":5}"#).await, Ok(None));
}

#[tokio::test]
async fn returns_error_for_invalid_json() {
    assert!(version_for_body(200, "not json").await.is_err());
}

#[tokio::test]
async fn returns_error_when_server_is_unreachable() {
    assert!(
        latest_version(Some(REPO), "http://127.0.0.1:1")
            .await
            .is_err()
    );
}

#[tokio::test]
async fn builds_url_from_repo_path() {
    let mut server = mockito::Server::new_async().await;
    let mock = server
        .mock("GET", Matcher::Exact(LATEST_PATH.to_string()))
        .with_body(r#"{"tag_name":"v0.9.0"}"#)
        .create_async()
        .await;
    assert_eq!(
        latest_version(Some(REPO), &server.url()).await,
        Ok(Some("0.9.0".to_string()))
    );
    mock.assert_async().await;
}
