//! Gives back the memory that pages you left still hold (owner 2027-01-02: "the memory keeps growing
//! when I switch tabs").
//!
//! Nothing leaks: a page that is closed is let go of. But the web engine cleans up when *it* thinks
//! it is worth it, and with plenty of memory in the computer that is late: after six rounds through
//! every page it held 156 MB, and 107 MB after a clean-up (Chromium on Linux). So the dashboard asks
//! for one when you have stopped switching (`src/hooks/useTidyMemory.ts`). It takes some 40 ms.

use tauri::WebviewWindow;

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
