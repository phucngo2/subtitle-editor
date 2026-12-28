/// GitHub repository (owner/repo) read at build time from the `GITHUB_REPO` env var.
/// Unset or empty skips the mobile update check.
pub const GITHUB_REPO: Option<&str> = option_env!("GITHUB_REPO");

/// Base URL of the GitHub REST API.
pub const GITHUB_API: &str = "https://api.github.com";
