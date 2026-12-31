use std::sync::Arc;
use std::time::Duration;

use crate::commands::automation::{LuaMedia, MACRO_TIMEOUT, run_macro};

const INPUT: &str = r#"{"fps":25,"selected":["a"],"lines":[
    {"class":"info","key":"PlayResX","value":"1920"},
    {"class":"dialogue","id":"a","layer":0,"start_time":1000,"end_time":2000,"style":"Default","actor":"","margin_l":0,"margin_r":0,"margin_t":0,"margin_b":0,"effect":"","text":"hi","comment":false}
]}"#;

const MACRO: &str = r#"
    aegisub.register_macro("Upper", "Uppercase text", function(subs, sel)
        for _, i in ipairs(sel) do subs[i].text = string.upper(subs[i].text) end
    end)
"#;

fn run(code: &str, index: Option<usize>, input: &str) -> Result<String, String> {
    run_macro(code, index, input, LuaMedia::default(), MACRO_TIMEOUT)
}

#[test]
fn lists_registered_macros() {
    let json = run(MACRO, None, INPUT).unwrap();
    assert!(json.contains(r#""entries":[{"#), "{json}");
    assert!(json.contains(r#""name":"Upper""#), "{json}");
}

#[test]
fn runs_macro_on_selected_lines() {
    let json = run(MACRO, Some(0), INPUT).unwrap();
    assert!(json.contains(r#""text":"HI""#), "{json}");
    assert!(json.contains(r#""selected":["a"]"#), "{json}");
}

#[test]
fn cancel_returns_cancelled_without_lines() {
    let code = r#"aegisub.register_macro("Stop", "", function() aegisub.cancel() end)"#;
    let json = run(code, Some(0), INPUT).unwrap();
    assert!(json.contains(r#""cancelled":true"#), "{json}");
}

#[test]
fn stops_macros_that_run_too_long() {
    let code = r#"aegisub.register_macro("Loop", "", function() while true do end end)"#;
    let error = run_macro(
        code,
        Some(0),
        INPUT,
        LuaMedia::default(),
        Duration::from_millis(200),
    )
    .unwrap_err();
    assert!(error.contains("too long"), "{error}");
}

#[test]
fn reports_script_errors() {
    let code = r#"aegisub.register_macro("Bad", "", function() error("boom", 0) end)"#;
    let error = run(code, Some(0), INPUT).unwrap_err();
    assert!(error.contains("boom"), "{error}");
}

#[test]
fn exposes_waveform_and_frame_slices_and_rejects_unknown_media_kinds() {
    let code = r#"aegisub.register_macro("Media", "", function(subs, sel)
        subs[sel[1]].text = __host_media("peaks", 1, 2) .. "|" ..
            __host_media("frames", 0, 2) .. "|" .. __host_media("unknown", 0, 2) ..
            __host_media("peaks", 99, 1)
    end)"#;
    let media = LuaMedia {
        peaks: vec![0.1, 0.2, 0.3, 0.4],
        frame_times: vec![0.0, 40.0, 80.0],
        ..LuaMedia::default()
    };
    let json = run_macro(code, Some(0), INPUT, media, MACRO_TIMEOUT).unwrap();
    assert!(json.contains(r#""text":"0.2,0.3|0,40|""#), "{json}");
}

#[test]
fn frame_from_ms_uses_real_frame_times_for_variable_frame_rate() {
    let code = r#"aegisub.register_macro("Frame", "", function(subs, sel)
        subs[sel[1]].text = tostring(aegisub.frame_from_ms(150))
    end)"#;
    let media = LuaMedia {
        peaks: vec![],
        frame_times: vec![0.0, 40.0, 80.0, 200.0],
        ..LuaMedia::default()
    };
    let input = INPUT.replacen(r#""fps":25,"#, r#""fps":25,"frame_count":4,"#, 1);
    let json = run_macro(code, Some(0), &input, media, MACRO_TIMEOUT).unwrap();
    assert!(json.contains(r#""text":"2""#), "{json}");
}

#[test]
fn dialog_stops_with_pending_form_until_answered() {
    let code = r#"aegisub.register_macro("Ask", "", function(subs, sel)
        local button, results = aegisub.dialog.display({ { class = "edit", name = "t", value = "x" } })
        if button == "Ok" then subs[sel[1]].text = results.t end
    end)"#;
    let pending = run(code, Some(0), INPUT).unwrap();
    assert!(pending.contains(r#""pending_dialog""#), "{pending}");

    let answered = format!(
        r#"{{"fps":25,"selected":["a"],"dialogs":[{{"button":"Ok","results":{{"t":"typed"}}}}],"lines":[{}]}}"#,
        r#"{"class":"dialogue","id":"a","layer":0,"start_time":1000,"end_time":2000,"style":"Default","actor":"","margin_l":0,"margin_r":0,"margin_t":0,"margin_b":0,"effect":"","text":"hi","comment":false}"#
    );
    let json = run(code, Some(0), &answered).unwrap();
    assert!(json.contains(r#""text":"typed""#), "{json}");
}

#[test]
fn filters_are_listed_with_their_kind() {
    let code = r#"aegisub.register_filter("Trim", "Trims text", 10, function() end)"#;
    let json = run(code, None, INPUT).unwrap();
    assert!(json.contains(r#""kind":"filter""#), "{json}");
}

#[test]
fn audio_samples_read_uploaded_pcm_for_the_range() {
    let code = r#"aegisub.register_macro("Pcm", "", function(subs, sel)
        local values = aegisub.audio_samples(0, 1)
        subs[sel[1]].text = tostring(#values) .. ":" .. tostring(values[3])
    end)"#;
    let media = LuaMedia {
        has_samples: true,
        samples: Some(Arc::new(vec![1, 2, -3, 4, 5, 6, 7, 8, 9, 10])),
        ..LuaMedia::default()
    };
    let json = run_macro(code, Some(0), INPUT, media, MACRO_TIMEOUT).unwrap();
    assert!(json.contains(r#""text":"9:-3""#), "{json}");
}

#[test]
fn open_dialog_replays_the_picked_path_and_reads_its_text() {
    let code = r#"aegisub.register_macro("Open", "", function(subs, sel)
        local path = aegisub.dialog.open("Pick", "", "", "*.txt", false, true)
        if path then subs[sel[1]].text = aegisub.read_file(path) end
    end)"#;
    let pending = run(code, Some(0), INPUT).unwrap();
    assert!(pending.contains(r#""kind":"open""#), "{pending}");

    let answered = INPUT.replacen(
        r#""fps":25,"#,
        r#""fps":25,"file_dialogs":[{"value":"/tmp/a.txt"}],"files":{"/tmp/a.txt":"from file"},"#,
        1,
    );
    let json = run(code, Some(0), &answered).unwrap();
    assert!(json.contains(r#""text":"from file""#), "{json}");
}

#[test]
fn cancelled_open_dialog_returns_nil() {
    let code = r#"aegisub.register_macro("Open", "", function(subs, sel)
        if aegisub.dialog.open("Pick") == nil then subs[sel[1]].text = "none" end
    end)"#;
    let answered = INPUT.replacen(r#""fps":25,"#, r#""fps":25,"file_dialogs":[{}],"#, 1);
    let json = run(code, Some(0), &answered).unwrap();
    assert!(json.contains(r#""text":"none""#), "{json}");
}

#[test]
fn write_file_only_writes_paths_chosen_with_save_dialog() {
    let code = r#"aegisub.register_macro("Save", "", function()
        local path = aegisub.dialog.save("Save", "", "out.ass", "*.ass")
        aegisub.write_file(path, "[Script Info]")
        aegisub.write_file("/etc/other", "nope")
    end)"#;
    let answered = INPUT.replacen(
        r#""fps":25,"#,
        r#""fps":25,"file_dialogs":[{"value":"/tmp/out.ass"}],"#,
        1,
    );
    let error = run(code, Some(0), &answered).unwrap_err();
    assert!(error.contains("chosen with aegisub.dialog.save"), "{error}");
}

#[test]
fn write_file_output_lists_saved_text() {
    let code = r#"aegisub.register_macro("Save", "", function()
        local path = aegisub.dialog.save("Save", "", "out.ass", "*.ass")
        aegisub.write_file(path, "[Script Info]")
    end)"#;
    let answered = INPUT.replacen(
        r#""fps":25,"#,
        r#""fps":25,"file_dialogs":[{"value":"/tmp/out.ass"}],"#,
        1,
    );
    let json = run(code, Some(0), &answered).unwrap();
    assert!(
        json.contains(r#""files_written":[{"path":"/tmp/out.ass","text":"[Script Info]"}]"#),
        "{json}"
    );
}
