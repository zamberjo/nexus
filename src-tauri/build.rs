use std::process::Command;

fn git(args: &[&str]) -> Option<String> {
    // The release builds Linux in a container where the checkout has another owner.
    let output = Command::new("git")
        .args(["-c", "safe.directory=*"])
        .args(args)
        .output()
        .ok()?;
    let text = String::from_utf8(output.stdout).ok()?.trim().to_owned();
    (output.status.success() && !text.is_empty()).then_some(text)
}

fn main() {
    let commit = git(&["rev-parse", "HEAD"]).or_else(|| std::env::var("GITHUB_SHA").ok());
    println!(
        "cargo:rustc-env=NEXUS_COMMIT={}",
        commit.unwrap_or_default()
    );
    println!("cargo:rerun-if-env-changed=GITHUB_SHA");
    // HEAD's log changes with every commit and checkout.
    if let Some(log) = git(&["rev-parse", "--git-path", "logs/HEAD"]) {
        println!("cargo:rerun-if-changed={log}");
    }
    tauri_build::build()
}
