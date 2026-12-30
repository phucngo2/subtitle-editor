use crate::commands::keyframes::parse_keyframe_times;

#[test]
fn parses_sorted_unique_times_and_skips_unreadable_lines() {
    let output = "2.000000\nN/A\n0.000000\n\n1.041667,\n2.000000\n-1.0\n";
    assert_eq!(parse_keyframe_times(output), vec![0.0, 1.041667, 2.0]);
}

#[test]
fn returns_nothing_for_empty_output() {
    assert!(parse_keyframe_times("").is_empty());
}
