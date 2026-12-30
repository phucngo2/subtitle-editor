use std::path::PathBuf;
use std::sync::Arc;

use crate::commands::automation::{LuaMedia, MACRO_TIMEOUT, read_lua_folder, run_macro};

const INPUT: &str = r#"{"fps":25,"selected":["a"],"lines":[
    {"class":"dialogue","id":"a","layer":0,"start_time":1000,"end_time":2000,"style":"Default","actor":"","margin_l":0,"margin_r":0,"margin_t":0,"margin_b":0,"effect":"","text":"hi","comment":false}
]}"#;

/// Writes `audio_samples(start_ms, end_ms)` into the selected line as "count:first".
fn sample_count_macro(start_ms: u32, end_ms: u32) -> String {
    format!(
        r#"aegisub.register_macro("Count", "", function(subs, sel)
            local values = aegisub.audio_samples({start_ms}, {end_ms})
            subs[sel[1]].text = tostring(#values) .. ":" .. tostring(values[1])
        end)"#
    )
}

fn with_samples(samples: Vec<i16>) -> LuaMedia {
    LuaMedia {
        has_samples: true,
        samples: Some(Arc::new(samples)),
        ..LuaMedia::default()
    }
}

#[test]
fn samples_starting_past_the_end_are_empty() {
    // 8 kHz, so 10 samples end at 1.25 ms. A read starting at 10 ms is past the data.
    let json = run_macro(
        &sample_count_macro(10, 20),
        Some(0),
        INPUT,
        with_samples(vec![1; 10]),
        MACRO_TIMEOUT,
    )
    .unwrap();
    assert!(json.contains(r#""text":"0:nil""#), "{json}");
}

#[test]
fn sample_reads_are_clamped_to_the_uploaded_length() {
    // A five second request covers 40001 samples, but only the 10 uploaded ones are returned.
    let json = run_macro(
        &sample_count_macro(0, 5000),
        Some(0),
        INPUT,
        with_samples(vec![7; 10]),
        MACRO_TIMEOUT,
    )
    .unwrap();
    assert!(json.contains(r#""text":"10:7""#), "{json}");
}

#[test]
fn sample_reads_are_empty_when_no_pcm_was_uploaded() {
    let json = run_macro(
        &sample_count_macro(0, 1000),
        Some(0),
        INPUT,
        LuaMedia::default(),
        MACRO_TIMEOUT,
    )
    .unwrap();
    assert!(json.contains(r#""text":"0:nil""#), "{json}");
}

/// A scratch folder under `target/`, so the tests never touch the system temp directory.
fn scratch_dir(name: &str) -> PathBuf {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("target")
        .join("test-scratch")
        .join(name);
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

#[test]
fn reading_a_missing_folder_returns_an_error() {
    let dir = scratch_dir("missing-folder").join("does-not-exist");

    let result =
        tauri::async_runtime::block_on(read_lua_folder(dir.to_string_lossy().into_owned()));

    assert!(result.is_err());
}

#[test]
fn folder_read_keeps_only_lua_files_in_name_order() {
    let dir = scratch_dir("lua-folder");
    std::fs::write(dir.join("b.lua"), "-- b").unwrap();
    std::fs::write(dir.join("a.lua"), "-- a").unwrap();
    std::fs::write(dir.join("notes.txt"), "not lua").unwrap();
    std::fs::write(dir.join("lua"), "no extension").unwrap();
    std::fs::create_dir(dir.join("nested.lua")).unwrap();

    let files = tauri::async_runtime::block_on(read_lua_folder(dir.to_string_lossy().into_owned()))
        .unwrap();

    let json = serde_json::to_value(&files).unwrap();
    let names: Vec<&str> = json
        .as_array()
        .unwrap()
        .iter()
        .map(|file| file["name"].as_str().unwrap())
        .collect();
    assert_eq!(names, ["a.lua", "b.lua"]);
    assert_eq!(json[0]["code"], "-- a");
}
