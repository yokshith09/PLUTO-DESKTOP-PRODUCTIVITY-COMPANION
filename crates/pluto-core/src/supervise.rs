//! Keeps long-running background tasks alive across unexpected panics.
//!
//! Runs the future inline (no nested spawn) so aborting the outer task stops the inner loop.

use std::collections::VecDeque;
use std::future::{poll_fn, Future};
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::task::Poll;
use std::time::Duration;

use tokio::time::Instant;

const DELAYS: [Duration; 3] = [
    Duration::from_secs(5),
    Duration::from_secs(30),
    Duration::from_secs(5 * 60),
];
const WINDOW: Duration = Duration::from_secs(60 * 60);
const MAX_FAILURES: usize = 5;

/// Run a task produced by `make`. If `make` or polling the future panics, log the task name
/// (never the panic text) and restart after 5 s, 30 s, then 5 min. Stops after 5 failures within
/// one hour, or immediately when the future completes normally.
pub async fn supervise<F, Fut>(name: &'static str, mut make: F)
where
    F: FnMut() -> Fut,
    Fut: Future<Output = ()>,
{
    let mut failures: VecDeque<Instant> = VecDeque::new();
    loop {
        // Drop any panic payload before the match so nothing extra stays live across `.await`.
        let fut = catch_unwind(AssertUnwindSafe(&mut make)).ok();
        let panicked = match fut {
            Some(fut) => run_once(fut).await,
            None => true,
        };
        if !panicked {
            return;
        }
        let now = Instant::now();
        while failures
            .front()
            .is_some_and(|&at| now.duration_since(at) >= WINDOW)
        {
            failures.pop_front();
        }
        failures.push_back(now);
        if failures.len() >= MAX_FAILURES {
            tracing::error!(task = name, "background task kept stopping and was left off");
            return;
        }
        let wait = DELAYS[(failures.len() - 1).min(DELAYS.len() - 1)];
        tracing::error!(
            task = name,
            retry_s = wait.as_secs(),
            "background task stopped unexpectedly; restarting"
        );
        tokio::time::sleep(wait).await;
    }
}

async fn run_once<Fut: Future<Output = ()>>(fut: Fut) -> bool {
    let mut fut = Box::pin(fut);
    poll_fn(
        |cx| match catch_unwind(AssertUnwindSafe(|| fut.as_mut().poll(cx))) {
            Ok(Poll::Pending) => Poll::Pending,
            Ok(Poll::Ready(())) => Poll::Ready(false),
            Err(_) => Poll::Ready(true),
        },
    )
    .await
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
    use std::sync::Arc;

    use tokio::sync::Notify;

    use super::*;

    fn assert_send<F: Future + Send>(_: &F) {}

    #[test]
    fn supervise_is_send_when_the_future_is_send() {
        let fut = supervise("check", || async {});
        assert_send(&fut);
    }

    #[tokio::test(start_paused = true)]
    async fn panics_twice_then_runs_on() {
        let runs = Arc::new(AtomicUsize::new(0));
        let done = Arc::new(Notify::new());
        let (r, d) = (Arc::clone(&runs), Arc::clone(&done));
        let task = tokio::spawn(supervise("retry", move || {
            let n = r.fetch_add(1, Ordering::SeqCst);
            let d = Arc::clone(&d);
            async move {
                if n < 2 {
                    panic!("boom {n}");
                }
                d.notify_one();
            }
        }));

        tokio::task::yield_now().await;
        assert_eq!(runs.load(Ordering::SeqCst), 1);

        tokio::time::advance(Duration::from_secs(4)).await;
        tokio::task::yield_now().await;
        assert_eq!(runs.load(Ordering::SeqCst), 1, "waits 5 s after first");

        tokio::time::advance(Duration::from_secs(1)).await;
        tokio::task::yield_now().await;
        assert_eq!(runs.load(Ordering::SeqCst), 2);

        tokio::time::advance(Duration::from_secs(29)).await;
        tokio::task::yield_now().await;
        assert_eq!(runs.load(Ordering::SeqCst), 2, "waits 30 s after second");

        tokio::time::advance(Duration::from_secs(1)).await;
        done.notified().await;
        task.await.unwrap();
        assert_eq!(runs.load(Ordering::SeqCst), 3);
    }

    #[tokio::test(start_paused = true)]
    async fn gives_up_after_the_fifth_failure_within_an_hour() {
        let start = Instant::now();
        let runs = Arc::new(AtomicUsize::new(0));
        let r = Arc::clone(&runs);
        supervise("flaky", move || {
            r.fetch_add(1, Ordering::SeqCst);
            async {
                panic!("always fails");
            }
        })
        .await;
        assert_eq!(runs.load(Ordering::SeqCst), 5);
        // Delays: 5 s + 30 s + 5 min + 5 min = 635 s; the fifth failure returns immediately.
        assert_eq!(start.elapsed(), Duration::from_secs(5 + 30 + 300 + 300));
    }

    #[tokio::test(start_paused = true)]
    async fn failures_more_than_an_hour_apart_never_give_up() {
        let runs = Arc::new(AtomicUsize::new(0));
        let r = Arc::clone(&runs);
        let start = Instant::now();
        supervise("spaced", move || {
            let n = r.fetch_add(1, Ordering::SeqCst);
            async move {
                if n < 6 {
                    tokio::time::sleep(Duration::from_secs(61 * 60)).await;
                    panic!("late failure {n}");
                }
            }
        })
        .await;
        assert_eq!(runs.load(Ordering::SeqCst), 7);
        // Each remembered window holds only 1 failure, so every retry waits 5 s (not 30 s / 5 min).
        assert_eq!(start.elapsed(), Duration::from_secs(6 * (61 * 60 + 5)));
    }

    #[tokio::test(start_paused = true)]
    async fn a_panic_in_make_counts_as_a_failure() {
        let runs = Arc::new(AtomicUsize::new(0));
        let r = Arc::clone(&runs);
        let start = Instant::now();
        supervise("bad-make", move || {
            let n = r.fetch_add(1, Ordering::SeqCst);
            if n < 2 {
                panic!("make boom {n}");
            }
            async {}
        })
        .await;
        assert_eq!(runs.load(Ordering::SeqCst), 3);
        assert_eq!(start.elapsed(), Duration::from_secs(35));

        let always = Arc::new(AtomicUsize::new(0));
        let a = Arc::clone(&always);
        supervise("always-bad-make", move || {
            let n = a.fetch_add(1, Ordering::SeqCst);
            if n < 10 {
                panic!("nope");
            }
            async {}
        })
        .await;
        assert_eq!(always.load(Ordering::SeqCst), 5);
    }

    #[tokio::test(start_paused = true)]
    async fn aborting_the_outer_task_stops_the_inner_loop() {
        struct Mark(Arc<AtomicBool>);
        impl Drop for Mark {
            fn drop(&mut self) {
                self.0.store(true, Ordering::SeqCst);
            }
        }

        let started = Arc::new(Notify::new());
        let dropped = Arc::new(AtomicBool::new(false));
        let (s, d) = (Arc::clone(&started), Arc::clone(&dropped));
        let task = tokio::spawn(supervise("abortable", move || {
            let s = Arc::clone(&s);
            let d = Arc::clone(&d);
            async move {
                let _guard = Mark(d);
                s.notify_one();
                std::future::pending::<()>().await;
            }
        }));

        started.notified().await;
        assert!(!dropped.load(Ordering::SeqCst));
        task.abort();
        let err = task.await.unwrap_err();
        assert!(err.is_cancelled());
        assert!(dropped.load(Ordering::SeqCst));
    }
}
