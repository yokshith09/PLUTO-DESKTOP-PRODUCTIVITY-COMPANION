//! Gives back the memory that pages you left still hold (owner 2027-01-02: "the memory keeps growing
//! when I switch tabs").
//!
//! Nothing leaks: a page that is closed is let go of. But the web engine cleans up when *it* thinks
//! it is worth it, and with plenty of memory in the computer that is late: after six rounds through
//! every page it held 156 MB, and 107 MB after a clean-up (Chromium on Linux). So the dashboard asks
//! for one when you have stopped switching (`src/hooks/useTidyMemory.ts`). It takes some 40 ms.

use tauri::WebviewWindow;

/// WebView2's flags. The first two are what wry passes by itself; giving our own replaces them, and
/// without the second the pet's sounds would wait for a click.
///
/// `--force_low_power_gpu`: on a computer with two graphics cards, use the one that saves power. The
/// fast one's driver alone took 322 MB on the owner's PC; with this 238 (2027-01-02). One card only:
/// it changes nothing.
#[cfg(any(windows, test))]
const ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required --force_low_power_gpu";

/// `ARGS` and whatever `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` holds. WebView2 ignores that variable
/// once an app passes flags of its own; the end-to-end driver needs it (R11), and so does trying a
/// flag on a PC without a new build.
#[cfg(windows)]
pub fn webview_args() -> String {
    with_extra(
        std::env::var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS")
            .ok()
            .as_deref(),
    )
}

#[cfg(any(windows, test))]
fn with_extra(extra: Option<&str>) -> String {
    match extra.map(str::trim).filter(|e| !e.is_empty()) {
        Some(extra) => format!("{ARGS} {extra}"),
        None => ARGS.into(),
    }
}

/// Ask the engine of this window to clean up now. WebView2 takes the request over its DevTools
/// call, so the page itself gets nothing it could misuse. WebKit on a Mac has no such call.
#[tauri::command]
pub fn memory_tidy(window: WebviewWindow) {
    #[cfg(windows)]
    {
        let asked = window.with_webview(|webview| {
            use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
            use windows::core::HSTRING;
            // SAFETY: on the window's own thread, with the live controller Tauri hands over.
            let done = unsafe {
                webview.controller().CoreWebView2().and_then(|view| {
                    view.CallDevToolsProtocolMethod(
                        &HSTRING::from("HeapProfiler.collectGarbage"),
                        &HSTRING::from("{}"),
                        &CallDevToolsProtocolMethodCompletedHandler::create(Box::new(
                            |_, _| Ok(()),
                        )),
                    )
                })
            };
            if let Err(error) = done {
                tracing::debug!(%error, "couldn't ask the web view to clean up");
            }
        });
        if let Err(error) = asked {
            tracing::debug!(%error, "no web view to clean up");
        }
    }
    #[cfg(not(windows))]
    let _ = window;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_window_gets_the_flags_and_a_tester_can_add_some() {
        for flag in [
            "msSmartScreenProtection",
            "--autoplay-policy=no-user-gesture-required",
            "--force_low_power_gpu",
        ] {
            assert!(with_extra(None).contains(flag), "{flag}");
        }
        // Flags that would weaken the browser's own protection stay out.
        for bad in ["no-sandbox", "disable-web-security", "site-isolation"] {
            assert!(!ARGS.contains(bad), "{bad}");
        }
        assert_eq!(with_extra(Some("  ")), ARGS);
        assert_eq!(
            with_extra(Some(" --disable-gpu ")),
            format!("{ARGS} --disable-gpu")
        );
        // A window built in code must pass them too, or WebView2 refuses to open it.
        assert!(include_str!("note_window.rs").contains("tidy::webview_args()"));
    }
}
