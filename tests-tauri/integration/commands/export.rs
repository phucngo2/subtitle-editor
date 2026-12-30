use crate::commands::export::{audio_args, parse_hwaccels, snapshot_args};

#[test]
fn snapshot_seeks_before_input_and_keeps_one_frame() {
    let args = snapshot_args("in.mkv", 83_500, "shot.png", false).unwrap();
    let ss = args.iter().position(|arg| arg == "-ss").unwrap();
    let input = args.iter().position(|arg| arg == "-i").unwrap();
    assert!(ss < input);
    assert_eq!(args[ss + 1], "83.500");
    assert!(args.windows(2).any(|pair| pair == ["-frames:v", "1"]));
    assert_eq!(args.last().unwrap(), "shot.png");
}

#[test]
fn jpeg_snapshot_sets_quality_and_png_does_not() {
    let jpg = snapshot_args("in.mp4", 0, "shot.JPG", false).unwrap();
    assert!(jpg.windows(2).any(|pair| pair == ["-q:v", "2"]));
    let png = snapshot_args("in.mp4", 0, "shot.png", false).unwrap();
    assert!(!png.iter().any(|arg| arg == "-q:v"));
}

#[test]
fn snapshot_rejects_unknown_or_missing_extension() {
    assert!(snapshot_args("in.mp4", 0, "shot.gif", false).is_err());
    assert!(snapshot_args("in.mp4", 0, "shot", false).is_err());
}

#[test]
fn hardware_decoding_is_requested_before_input_only_when_enabled() {
    let hw = snapshot_args("in.mp4", 0, "shot.png", true).unwrap();
    let accel = hw.windows(2).position(|pair| pair == ["-hwaccel", "auto"]);
    let input = hw.iter().position(|arg| arg == "-i").unwrap();
    assert!(accel.unwrap() < input);
    let sw = snapshot_args("in.mp4", 0, "shot.png", false).unwrap();
    assert!(!sw.iter().any(|arg| arg == "-hwaccel"));
}

#[test]
fn parses_hwaccel_method_names_after_header() {
    let output = "Hardware acceleration methods:\nvideotoolbox\n cuda \n\n";
    assert_eq!(parse_hwaccels(output), vec!["videotoolbox", "cuda"]);
    assert!(parse_hwaccels("nothing here").is_empty());
}

#[test]
fn audio_picks_codec_from_extension() {
    let wav = audio_args("in.mp4", "out.wav").unwrap();
    assert!(wav.windows(2).any(|pair| pair == ["-acodec", "pcm_s16le"]));
    assert!(wav.windows(2).any(|pair| pair == ["-map", "0:a:0"]));
    let m4a = audio_args("in.mp4", "out.m4a").unwrap();
    assert!(m4a.windows(2).any(|pair| pair == ["-acodec", "aac"]));
}

#[test]
fn audio_rejects_unknown_extension() {
    assert!(audio_args("in.mp4", "out.ogg").is_err());
}
