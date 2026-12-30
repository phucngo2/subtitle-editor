use crate::greet;

#[test]
fn greet_includes_the_name() {
    assert_eq!(greet("Ann"), "Hello, Ann! You've been greeted from Rust!");
}
