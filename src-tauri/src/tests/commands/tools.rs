use crate::commands::tools::resolve_tool;

#[test]
fn returns_none_for_a_missing_tool() {
    assert!(resolve_tool(None, "subtitle-editor-missing-tool").is_none());
}

#[test]
fn ignores_an_app_folder_copy_that_does_not_run() {
    let dir = std::env::temp_dir().join("subtitle-editor-tools-test");
    std::fs::create_dir_all(&dir).unwrap();
    let fake = dir.join(format!(
        "subtitle-editor-fake-tool{}",
        std::env::consts::EXE_SUFFIX
    ));
    std::fs::write(&fake, "not a binary").unwrap();
    assert!(resolve_tool(Some(&dir), "subtitle-editor-fake-tool").is_none());
    std::fs::remove_file(&fake).unwrap();
}
