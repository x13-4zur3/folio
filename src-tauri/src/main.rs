#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ollama;

use std::{
    fs::OpenOptions,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, DragDropEvent, Emitter, Manager, WindowEvent};
use tauri_plugin_fs::FsExt;
use url::Url;

#[derive(Default)]
struct PendingPaths(Mutex<Vec<PathBuf>>);

fn is_import_path(path: &Path) -> bool {
    path.is_file()
        && path
            .extension()
            .and_then(|ext| ext.to_str())
            .is_some_and(|ext| {
                matches!(
                    ext.to_ascii_lowercase().as_str(),
                    "csv" | "tsv" | "xlsx" | "txt" | "md" | "pdf" | "folio"
                )
            })
}

fn workspace_argument(argument: &str, cwd: &Path) -> Option<PathBuf> {
    if argument.starts_with('-') {
        return None;
    }
    let path = if argument.starts_with("file:") {
        Url::parse(argument).ok()?.to_file_path().ok()?
    } else {
        cwd.join(argument)
    };
    let is_workspace = path.extension()?.to_str()?.eq_ignore_ascii_case("folio");
    is_workspace.then_some(path)
}

fn enqueue(app: &AppHandle, paths: impl IntoIterator<Item = PathBuf>) {
    let pending = app.state::<PendingPaths>();
    let mut queue = pending.0.lock().expect("workspace path queue");
    let count = queue.len();
    for path in paths {
        if !path
            .extension()
            .and_then(|ext| ext.to_str())
            .is_some_and(|ext| ext.eq_ignore_ascii_case("folio"))
        {
            continue;
        }
        let Ok(path) = path.canonicalize() else {
            continue;
        };
        if path.is_file() && !queue.contains(&path) {
            queue.push(path);
        }
    }
    if queue.len() > count {
        drop(queue);
        let _ = app.emit_to("main", "folio-workspaces-ready", ());
    }
}

#[tauri::command]
fn take_workspace_paths(
    app: AppHandle,
    pending: tauri::State<PendingPaths>,
) -> Result<Vec<PathBuf>, String> {
    let mut queue = pending
        .0
        .lock()
        .map_err(|_| "Could not read open workspace requests.")?;
    let files = std::mem::take(&mut *queue);
    drop(queue);
    let scope = app.fs_scope();
    for file in &files {
        scope.allow_file(file).map_err(|err| err.to_string())?;
    }
    Ok(files)
}

#[tauri::command]
fn stage_export(app: AppHandle, destination: PathBuf) -> Result<PathBuf, String> {
    if !destination.is_absolute()
        || !app.fs_scope().is_allowed(&destination)
        || destination.is_dir()
    {
        return Err("Choose a destination with the Save dialog.".into());
    }
    let parent = destination.parent().ok_or("Invalid save destination.")?;
    let temporary = parent.join(format!(".folio-{}.tmp", uuid::Uuid::new_v4()));
    OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temporary)
        .map_err(|err| err.to_string())?;
    if let Err(err) = app.fs_scope().allow_file(&temporary) {
        let _ = std::fs::remove_file(&temporary);
        return Err(err.to_string());
    }
    Ok(temporary)
}

fn main() {
    let builder = tauri::Builder::default();
    // Register single-instance handling before the other plugins, so a second process hands off immediately.
    #[cfg(any(target_os = "linux", target_os = "windows"))]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
        enqueue(
            app,
            args.iter()
                .skip(1)
                .filter_map(|arg| workspace_argument(arg, Path::new(&cwd))),
        );
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    }));

    builder
        .manage(PendingPaths::default())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .on_window_event(|window, event| {
            if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
                let scope = window.fs_scope();
                for path in paths.iter().filter(|path| is_import_path(path)) {
                    let _ = scope.allow_file(path);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            take_workspace_paths,
            stage_export,
            ollama::discover_ollama,
            ollama::stream_ollama,
        ])
        .setup(|app| {
            if let Ok(cwd) = std::env::current_dir() {
                enqueue(
                    app.handle(),
                    std::env::args()
                        .skip(1)
                        .filter_map(|arg| workspace_argument(&arg, &cwd)),
                );
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("could not initialize Folio")
        .run(|_app, _event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = _event {
                enqueue(
                    _app,
                    urls.into_iter().filter_map(|url| url.to_file_path().ok()),
                );
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn opens_only_workspace_files_and_resolves_relative_arguments() {
        let cwd = std::env::temp_dir();
        assert_eq!(
            workspace_argument("my data.FOLIO", &cwd),
            Some(cwd.join("my data.FOLIO"))
        );
        assert!(workspace_argument("--inspect", &cwd).is_none());
        assert!(workspace_argument("data.csv", &cwd).is_none());
    }
}
