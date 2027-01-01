mod update;
mod watcher;

use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow, WindowEvent};

use watcher::{latest_due, tooltip_text, AlertDto};

const TRAY_ID: &str = "main";
const WINDOW: &str = "main";
const TICK: Duration = Duration::from_millis(500);

#[derive(Default)]
struct BreakState {
    ends_at_ms: Option<i64>,
    schedule: Vec<AlertDto>,
    last_check_ms: i64,
    always_on_top: bool,
}

type Shared = Arc<Mutex<BreakState>>;

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// The UI tells us about the running break; from here on the watcher owns the timing.
#[tauri::command]
fn set_break(state: State<Shared>, ends_at_ms: Option<i64>, schedule: Vec<AlertDto>) {
    let mut s = state.lock().unwrap();
    s.ends_at_ms = ends_at_ms;
    s.schedule = schedule;
    // The UI sends only alerts still ahead; never replay anything older than this moment.
    s.last_check_ms = now_ms();
}

#[tauri::command]
fn set_always_on_top(state: State<Shared>, window: WebviewWindow, on: bool) {
    state.lock().unwrap().always_on_top = on;
    let _ = window.set_always_on_top(on);
}

fn show_and_focus(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(WINDOW) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Bring the window up when time runs out without taking the keyboard:
/// she may already be back and typing to a customer.
#[cfg(windows)]
fn show_quietly(w: &WebviewWindow, keep_on_top: bool) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, ShowWindow, HWND_NOTOPMOST, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE,
        SWP_NOSIZE, SW_SHOWNOACTIVATE,
    };
    let Ok(hwnd) = w.hwnd() else { return };
    let hwnd = hwnd.0 as _;
    const FLAGS: u32 = SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE;
    unsafe {
        ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        // Showing does not lift a window that is merely covered by others.
        // Raise it above everything, then drop the "always" part again if she
        // has that setting off.
        SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, FLAGS);
        if !keep_on_top {
            SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, FLAGS);
        }
    }
}

#[cfg(not(windows))]
fn show_quietly(w: &WebviewWindow, _keep_on_top: bool) {
    let _ = w.show();
}

fn spawn_watcher(app: AppHandle, state: Shared) {
    thread::spawn(move || {
        let mut shown_tooltip = String::new();
        loop {
            thread::sleep(TICK);
            // Wall clock on every pass, so sleep or a stalled thread cannot make us drift.
            let now = now_ms();
            let (tooltip, due, keep_on_top) = {
                let mut s = state.lock().unwrap();
                let due = latest_due(&s.schedule, s.last_check_ms, now);
                s.last_check_ms = now;
                (tooltip_text(s.ends_at_ms, now), due, s.always_on_top)
            };

            if tooltip != shown_tooltip {
                if let Some(tray) = app.tray_by_id(TRAY_ID) {
                    let _ = tray.set_tooltip(Some(&tooltip));
                }
                shown_tooltip = tooltip;
            }

            if let Some(alert) = due {
                if alert.kind == "end" {
                    if let Some(w) = app.get_webview_window(WINDOW) {
                        show_quietly(&w, keep_on_top);
                    }
                }
                let _ = app.emit("alert-due", alert);
            }
        }
    });
}

pub fn run() {
    let state: Shared = Arc::default();

    let builder = tauri::Builder::default()
        // A second launch just brings the running window forward: one timer, ever.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_and_focus(app);
        }));
    #[cfg(windows)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    builder
        .manage(state.clone())
        .invoke_handler(tauri::generate_handler![set_break, set_always_on_top])
        .setup(move |app| {
            let open = MenuItem::with_id(app, "open", "Открыть", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;

            TrayIconBuilder::with_id(TRAY_ID)
                .icon(app.default_window_icon().expect("bundled icon").clone())
                .tooltip("Перерыв")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_and_focus(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_and_focus(tray.app_handle());
                    }
                })
                .build(app)?;

            spawn_watcher(app.handle().clone(), state.clone());
            #[cfg(all(windows, not(debug_assertions)))]
            update::spawn(app.handle().clone(), {
                let state = state.clone();
                move || state.lock().unwrap().ends_at_ms.is_some()
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            // The close button hides to the tray; the timer keeps running.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("failed to start the app");
}
