use std::env;

fn main() {
    tauri_build::build();

    // Forward variables from `src-tauri/.env` to rustc so `option_env!` can read them.
    // A value already set in the shell wins over the file.
    println!("cargo::rerun-if-changed=.env");
    for key in ["GITHUB_REPO"] {
        println!("cargo::rerun-if-env-changed={key}");
        if env::var_os(key).is_some() {
            continue;
        }
        if let Ok(entries) = dotenvy::from_path_iter(".env") {
            for (name, value) in entries.flatten() {
                if name == key {
                    println!("cargo::rustc-env={name}={value}");
                }
            }
        }
    }
}
