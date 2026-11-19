//! Watches the wall clock for the running break. This lives in native code
//! because Windows throttles timers in hidden webviews, and a late alarm is
//! the one thing this app must not do.

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct AlertDto {
    pub at_ms: i64,
    pub kind: String,
}

/// The alert to fire now, out of those that became due in (after_ms, now_ms].
/// After sleep several may be overdue and only one should sound: the main
/// signal if it was among them (she has not heard it yet), otherwise the latest.
pub fn latest_due(schedule: &[AlertDto], after_ms: i64, now_ms: i64) -> Option<AlertDto> {
    let mut due = schedule
        .iter()
        .filter(|a| a.at_ms > after_ms && a.at_ms <= now_ms)
        .peekable();
    due.peek()?;
    let due: Vec<&AlertDto> = due.collect();
    due.iter()
        .find(|a| a.kind == "end")
        .or_else(|| due.iter().max_by_key(|a| a.at_ms))
        .map(|a| (*a).clone())
}

/// Tray tooltip for the given break end (None: no break running).
pub fn tooltip_text(ends_at_ms: Option<i64>, now_ms: i64) -> String {
    let Some(ends_at) = ends_at_ms else {
        return "Перерыв".into();
    };
    let left_ms = ends_at - now_ms;
    if left_ms > 0 {
        // Round up, like the big clock: 00:00 only when time is really out.
        let secs = (left_ms + 999) / 1000;
        format!("Перерыв: {:02}:{:02}", secs / 60, secs % 60)
    } else {
        let secs = -left_ms / 1000;
        format!("Перебор: +{:02}:{:02}", secs / 60, secs % 60)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn schedule() -> Vec<AlertDto> {
        let a = |at_ms: i64, kind: &str| AlertDto { at_ms, kind: kind.into() };
        vec![
            a(840_000, "warn"),
            a(900_000, "end"),
            a(960_000, "remind"),
            a(1_020_000, "remind"),
            a(1_080_000, "remind"),
            a(1_140_000, "remind"),
            a(1_200_000, "remind"),
        ]
    }

    #[test]
    fn returns_alert_that_became_due() {
        let due = latest_due(&schedule(), 0, 850_000).unwrap();
        assert_eq!((due.at_ms, due.kind.as_str()), (840_000, "warn"));
    }

    #[test]
    fn returns_none_when_nothing_new_is_due() {
        assert_eq!(latest_due(&schedule(), 850_000, 870_000), None);
    }

    #[test]
    fn does_not_repeat_an_alert_at_the_boundary() {
        assert_eq!(latest_due(&schedule(), 840_000, 850_000), None);
    }

    #[test]
    fn collapses_missed_reminders_into_the_latest() {
        let due = latest_due(&schedule(), 950_000, 1_100_000).unwrap();
        assert_eq!((due.at_ms, due.kind.as_str()), (1_080_000, "remind"));
    }

    #[test]
    fn plays_the_main_signal_when_the_end_was_slept_through() {
        let due = latest_due(&schedule(), 0, 1_100_000).unwrap();
        assert_eq!((due.at_ms, due.kind.as_str()), (900_000, "end"));
    }

    #[test]
    fn tooltip_without_a_break() {
        assert_eq!(tooltip_text(None, 0), "Перерыв");
    }

    #[test]
    fn tooltip_counts_down_rounding_up() {
        assert_eq!(tooltip_text(Some(900_000), 132_500), "Перерыв: 12:48");
        assert_eq!(tooltip_text(Some(900_000), 0), "Перерыв: 15:00");
    }

    #[test]
    fn tooltip_counts_up_in_overrun() {
        assert_eq!(tooltip_text(Some(900_000), 900_000), "Перебор: +00:00");
        assert_eq!(tooltip_text(Some(900_000), 980_900), "Перебор: +01:20");
    }
}
