use super::*;
use std::sync::{
    Arc,
    atomic::{AtomicUsize, Ordering},
};

fn face(
    source: fontdb::Source,
    index: u32,
    families: &[&str],
    postscript: &str,
) -> fontdb::FaceInfo {
    fontdb::FaceInfo {
        id: fontdb::ID::dummy(),
        source,
        index,
        families: families
            .iter()
            .map(|name| (name.to_string(), fontdb::Language::English_UnitedStates))
            .collect(),
        post_script_name: postscript.into(),
        style: fontdb::Style::Normal,
        weight: fontdb::Weight::NORMAL,
        stretch: fontdb::Stretch::Normal,
        monospaced: false,
    }
}

struct FontFile(PathBuf);

impl FontFile {
    fn new(bytes: &[u8]) -> Self {
        static NEXT_ID: AtomicUsize = AtomicUsize::new(0);
        let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("target")
            .join("test-scratch");
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join(format!(
            "font-{}-{}.ttf",
            std::process::id(),
            NEXT_ID.fetch_add(1, Ordering::Relaxed)
        ));
        std::fs::write(&path, bytes).unwrap();
        Self(path)
    }

    fn state(&self) -> SystemFonts {
        SystemFonts(Mutex::new(vec![(
            SystemFont {
                id: 0,
                file_name: "font.ttf".into(),
                families: vec!["Test Family".into()],
            },
            self.0.clone(),
        )]))
    }
}

impl Drop for FontFile {
    fn drop(&mut self) {
        if self.0.exists() {
            std::fs::remove_file(&self.0).unwrap();
        }
    }
}

#[test]
fn groups_collection_faces_by_path_and_deduplicates_names() {
    let path = PathBuf::from("fonts/collection.ttc");
    let mut database = fontdb::Database::new();
    database.push_face_info(face(
        fontdb::Source::File(path.clone()),
        0,
        &["Family", "Localized Family"],
        "Family-Regular",
    ));
    database.push_face_info(face(
        fontdb::Source::SharedFile(path.clone(), Arc::new(vec![0u8])),
        1,
        &["Family"],
        "Family-Bold",
    ));
    let fonts = collect_fonts(&database).unwrap();
    assert_eq!(fonts.len(), 1);
    assert_eq!(fonts[0].1, path);
    assert_eq!(
        fonts[0].0.families,
        [
            "Family",
            "Localized Family",
            "Family-Regular",
            "Family-Bold"
        ]
    );
}

#[test]
fn keeps_separate_files_and_assigns_ids_in_path_order() {
    let mut database = fontdb::Database::new();
    database.push_face_info(face(
        fontdb::Source::File("fonts/z-bold.ttf".into()),
        0,
        &["Family"],
        "Family-Bold",
    ));
    database.push_face_info(face(
        fontdb::Source::File("fonts/a-regular.ttf".into()),
        0,
        &["Family"],
        "Family-Regular",
    ));
    let fonts = collect_fonts(&database).unwrap();
    assert_eq!(fonts.len(), 2);
    assert_eq!(fonts[0].0.id, 0);
    assert_eq!(fonts[0].0.file_name, "a-regular.ttf");
    assert_eq!(fonts[1].0.id, 1);
    assert_eq!(fonts[1].0.file_name, "z-bold.ttf");
}

#[test]
fn reports_empty_scans_and_ignores_non_file_sources() {
    let mut database = fontdb::Database::new();
    assert_eq!(
        collect_fonts(&database).err().unwrap(),
        "No readable system fonts were found."
    );
    database.push_face_info(face(
        fontdb::Source::Binary(Arc::new(vec![0u8])),
        0,
        &["Memory Font"],
        "MemoryFont",
    ));
    assert!(collect_fonts(&database).is_err());
    database.push_face_info(face(
        fontdb::Source::File("fonts/local.ttf".into()),
        0,
        &["Local Font"],
        "LocalFont",
    ));
    let fonts = collect_fonts(&database).unwrap();
    assert_eq!(fonts.len(), 1);
    assert_eq!(fonts[0].0.file_name, "local.ttf");
}

#[test]
fn serializes_camel_case_metadata_without_exposing_paths() {
    let file = FontFile::new(&[1]);
    let state = file.state();
    let fonts = state.0.lock().unwrap();
    assert_eq!(
        serde_json::to_value(&fonts[0].0).unwrap(),
        serde_json::json!({
            "id": 0, "fileName": "font.ttf", "families": ["Test Family"],
        })
    );
}

#[tokio::test]
async fn reads_exact_binary_bytes_from_a_scanned_file() {
    let bytes = [0, 255, 128, 13, 10, 0];
    let file = FontFile::new(&bytes);
    assert_eq!(read_font_bytes(0, &file.state()).await.unwrap(), bytes);
}

#[tokio::test]
async fn rejects_ids_not_present_in_the_scan() {
    let file = FontFile::new(&[1]);
    for id in [1, usize::MAX] {
        assert_eq!(
            read_font_bytes(id, &file.state()).await.unwrap_err(),
            "Font not found. Scan installed fonts again."
        );
    }
    assert!(read_font_bytes(0, &SystemFonts::default()).await.is_err());
}

#[tokio::test]
async fn reports_fonts_removed_after_scanning() {
    let file = FontFile::new(&[1]);
    let state = file.state();
    std::fs::remove_file(&file.0).unwrap();
    assert!(
        read_font_bytes(0, &state)
            .await
            .unwrap_err()
            .starts_with("Could not read the installed font:")
    );
}

#[tokio::test]
async fn reports_poisoned_state_instead_of_panicking() {
    let state = SystemFonts::default();
    let _ = std::panic::catch_unwind(|| {
        let _guard = state.0.lock().unwrap();
        panic!("poison the test mutex");
    });
    assert!(
        read_font_bytes(0, &state)
            .await
            .unwrap_err()
            .contains("poisoned")
    );
}

#[tokio::test]
async fn writes_fonts_and_zips_but_no_other_files() {
    use tauri::{
        ipc::{CallbackFn, InvokeBody},
        test::{INVOKE_KEY, get_ipc_response, mock_builder, mock_context, noop_assets},
        webview::InvokeRequest,
    };

    let fixture = FontFile::new(&[1]);
    let folder = fixture.0.with_extension("collected ü");
    let app = mock_builder()
        .invoke_handler(tauri::generate_handler![write_collected_file])
        .build(mock_context(noop_assets()))
        .unwrap();
    let webview = tauri::WebviewWindowBuilder::new(&app, "main", Default::default())
        .build()
        .unwrap();
    let write = |path: Option<&std::path::Path>, body: InvokeBody| {
        let mut headers = tauri::http::HeaderMap::new();
        if let Some(path) = path {
            let encoded = percent_encoding::utf8_percent_encode(
                path.to_str().unwrap(),
                percent_encoding::NON_ALPHANUMERIC,
            )
            .to_string();
            headers.insert("x-path", encoded.parse().unwrap());
        }
        get_ipc_response(
            &webview,
            InvokeRequest {
                cmd: "write_collected_file".into(),
                callback: CallbackFn(0),
                error: CallbackFn(1),
                url: "tauri://localhost".parse().unwrap(),
                body,
                headers,
                invoke_key: INVOKE_KEY.into(),
            },
        )
        .map(|response| response.deserialize::<bool>().unwrap())
    };
    let raw = |bytes: &[u8]| InvokeBody::Raw(bytes.to_vec());

    let font = folder.join("a.TTF");
    assert!(write(Some(&font), raw(b"OTTO first")).unwrap());
    assert!(!write(Some(&font), raw(b"OTTO second")).unwrap());
    assert_eq!(std::fs::read(&font).unwrap(), b"OTTO first");

    let zip = folder.join("fonts.zip");
    assert!(write(Some(&zip), raw(b"PK long content")).unwrap());
    assert!(write(Some(&zip), raw(b"PK new")).unwrap());
    assert_eq!(std::fs::read(&zip).unwrap(), b"PK new");

    for (path, bytes) in [
        (folder.join("run.sh"), &b"OTTO"[..]),
        (folder.join("b.ttf"), b"#!/bin/sh"),
        (folder.join("b.zip"), b"OTTO"),
        (PathBuf::from("relative.ttf"), b"OTTO"),
        (font.join("child.ttf"), b"OTTO"),
    ] {
        assert!(write(Some(&path), raw(bytes)).is_err(), "{path:?}");
    }
    assert!(write(None, raw(b"OTTO")).is_err());
    assert!(write(Some(&font), InvokeBody::Json(serde_json::json!({}))).is_err());

    std::fs::remove_file(font).unwrap();
    std::fs::remove_file(zip).unwrap();
    std::fs::remove_dir(folder).unwrap();
}

#[cfg(unix)]
#[tokio::test]
async fn symlinks_only_scanned_fonts() {
    let file = FontFile::new(&[1, 2, 3]);
    let folder = file.0.with_extension("links");
    let state = file.state();
    assert!(link_font(0, &folder, &state).unwrap());
    assert!(!link_font(0, &folder, &state).unwrap());
    let link = folder.join(file.0.file_name().unwrap());
    assert_eq!(std::fs::read_link(&link).unwrap(), file.0);
    assert!(link_font(1, &folder, &state).is_err());
    assert!(link_font(0, std::path::Path::new("relative"), &state).is_err());
    assert!(link_font(0, &file.0, &state).is_err());
    std::fs::remove_file(link).unwrap();
    std::fs::remove_dir(folder).unwrap();
}

#[test]
#[ignore = "requires installed system fonts"]
fn scans_readable_fonts_with_families() {
    let fonts = discover().unwrap();
    assert!(!fonts.is_empty());
    for (font, path) in fonts {
        assert!(!font.families.is_empty());
        assert!(!std::fs::read(path).unwrap().is_empty());
    }
}
