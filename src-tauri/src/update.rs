//! Keeps the app up to date on its own. Installing closes and reopens the
//! window, so this file is mostly about when that is allowed to happen.

use std::time::Duration;

/// She has only just opened the app, so a window that blinks is no surprise.
const JUST_OPENED: Duration = Duration::from_secs(60);
/// No keyboard or mouse for this long: nobody is typing to a customer.
const LEFT_ALONE: Duration = Duration::from_secs(5 * 60);
/// The installer runs after the app has quit, so a broken one would close the
/// app on every launch. One attempt per version a day keeps it usable.
const RETRY_AFTER: Duration = Duration::from_secs(24 * 3600);

/// Whether the app may close for a moment to install an update.
pub fn may_install(on_break: bool, since_launch: Duration, idle: Duration) -> bool {
    !on_break && (since_launch < JUST_OPENED || idle >= LEFT_ALONE)
}

/// `last` is the version installed last time and how long ago that was.
pub fn tried_recently(last: Option<(&str, Duration)>, version: &str) -> bool {
    last.is_some_and(|(v, ago)| v == version && ago < RETRY_AFTER)
}

#[cfg(all(windows, not(debug_assertions)))]
pub use auto::spawn;

#[cfg(all(windows, not(debug_assertions)))]
mod auto {
    use std::error::Error;
    use std::path::Path;
    use std::time::{Duration, Instant};
    use std::{fs, thread};

    use tauri::{async_runtime::block_on, AppHandle, Manager};
    use tauri_plugin_updater::UpdaterExt;

    use super::{may_install, tried_recently};

    const CHECK_EVERY: Duration = Duration::from_secs(4 * 3600);
    /// The network may not be up yet when the app starts with the working day.
    const CHECK_AGAIN_AFTER_ERROR: Duration = Duration::from_secs(10 * 60);
    const WAIT_STEP: Duration = Duration::from_secs(5);

    pub fn spawn(app: AppHandle, on_break: impl Fn() -> bool + Send + 'static) {
        let launched = Instant::now();
        thread::spawn(move || {
            // Give the page time to report a break that was running before a restart.
            thread::sleep(WAIT_STEP);
            loop {
                // Updating is never worth bothering her: on any failure just try later.
                let pause = match update(&app, launched, &on_break) {
                    Ok(()) => CHECK_EVERY,
                    Err(_) => CHECK_AGAIN_AFTER_ERROR,
                };
                thread::sleep(pause);
            }
        });
    }

    /// Returns when there is nothing to do; a started installer ends the process.
    fn update(
        app: &AppHandle,
        launched: Instant,
        on_break: &impl Fn() -> bool,
    ) -> Result<(), Box<dyn Error>> {
        let Some(update) = block_on(app.updater()?.check())? else { return Ok(()) };
        let marker = app.path().app_local_data_dir()?.join("last-update.txt");
        let last = read_marker(&marker);
        if tried_recently(last.as_ref().map(|(v, ago)| (v.as_str(), *ago)), &update.version) {
            return Ok(());
        }
        let installer = block_on(update.download(|_, _| {}, || {}))?;
        while !may_install(on_break(), launched.elapsed(), idle_time()) {
            thread::sleep(WAIT_STEP);
        }
        // No marker, no install: it is what stops a broken installer from looping.
        fs::write(&marker, &update.version)?;
        update.install(installer)?;
        Ok(())
    }

    fn read_marker(path: &Path) -> Option<(String, Duration)> {
        let version = fs::read_to_string(path).ok()?;
        let written = fs::metadata(path).and_then(|m| m.modified()).ok()?;
        Some((version, written.elapsed().unwrap_or_default()))
    }

    /// Time since the last key press or mouse move anywhere in Windows.
    fn idle_time() -> Duration {
        use windows_sys::Win32::System::SystemInformation::GetTickCount;
        use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
        let mut info = LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
        // Both counters wrap every 49 days, hence the wrapping difference.
        unsafe {
            if GetLastInputInfo(&mut info) == 0 {
                return Duration::ZERO;
            }
            Duration::from_millis(GetTickCount().wrapping_sub(info.dwTime).into())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MIN: Duration = Duration::from_secs(60);
    const LONG_AGO: Duration = Duration::from_secs(8 * 3600);

    #[test]
    fn installs_right_after_launch() {
        assert!(may_install(false, Duration::from_secs(5), Duration::ZERO));
    }

    #[test]
    fn never_installs_during_a_break() {
        assert!(!may_install(true, Duration::from_secs(5), Duration::ZERO));
        assert!(!may_install(true, LONG_AGO, 20 * MIN));
    }

    #[test]
    fn waits_while_she_is_at_the_keyboard() {
        assert!(!may_install(false, LONG_AGO, Duration::from_secs(20)));
    }

    #[test]
    fn installs_once_the_computer_is_left_alone() {
        assert!(may_install(false, LONG_AGO, 5 * MIN));
    }

    #[test]
    fn does_not_retry_a_version_that_just_failed() {
        assert!(tried_recently(Some(("0.3.0", 10 * MIN)), "0.3.0"));
    }

    #[test]
    fn retries_a_failed_version_the_next_day() {
        assert!(!tried_recently(Some(("0.3.0", Duration::from_secs(25 * 3600))), "0.3.0"));
    }

    #[test]
    fn a_failed_version_does_not_block_the_next_one() {
        assert!(!tried_recently(Some(("0.3.0", MIN)), "0.3.1"));
        assert!(!tried_recently(None, "0.3.0"));
    }
}
