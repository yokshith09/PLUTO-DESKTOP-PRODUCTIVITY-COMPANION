//! What the vault needs from the operating system: a safe place for its key (Windows Credential
//! Manager, the macOS Keychain), a clipboard that marks a copy as secret, and whether the screen
//! is locked. Thin and per system; the rules are in `pluto_core::vault`.
//!
//! Windows and macOS code here is compiled by CI and not yet tried on a real PC (Unverified).
//! Anywhere else there is no place for the key: a vault then needs a password, and nothing is
//! ever written to a plain file instead.

use std::sync::Arc;

use pluto_core::vault::clip::SecretClipboard;
use pluto_core::vault::KeyStore;

pub fn key_store() -> Arc<dyn KeyStore> {
    Arc::new(os::Keys)
}
pub fn clipboard() -> Arc<dyn SecretClipboard> {
    Arc::new(os::Clip)
}
pub use os::{before_sleep, screen_locked};

/// The name the key is kept under, as the person sees it in Credential Manager or Keychain Access.
#[cfg_attr(not(any(windows, target_os = "macos")), allow(dead_code))]
const SERVICE: &str = "Pluto Vault";

#[cfg(windows)]
mod os {
    use pluto_core::error::{AppError, Result};
    use pluto_core::vault::clip::{Cleared, SecretClipboard};
    use pluto_core::vault::{Key, KeyStore};
    use windows_sys::Win32::Foundation::{GetLastError, GlobalFree, ERROR_NOT_FOUND, HANDLE};
    use windows_sys::Win32::Security::Credentials::{
        CredDeleteW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE,
        CRED_TYPE_GENERIC,
    };
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, GetClipboardData, IsClipboardFormatAvailable,
        OpenClipboard, SetClipboardData,
    };
    use windows_sys::Win32::System::Memory::{
        GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE,
    };
    use windows_sys::Win32::System::Power::{
        PowerRegisterSuspendResumeNotification, DEVICE_NOTIFY_SUBSCRIBE_PARAMETERS,
    };
    use windows_sys::Win32::System::RemoteDesktop::{
        WTSFreeMemory, WTSQuerySessionInformationW, WTSSessionInfoEx, WTSINFOEXW,
        WTS_CURRENT_SERVER_HANDLE, WTS_CURRENT_SESSION, WTS_SESSIONSTATE_LOCK,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{DEVICE_NOTIFY_CALLBACK, PBT_APMSUSPEND};
    use zeroize::{Zeroize, Zeroizing};

    use crate::clipboard::os::format;
    use crate::clipboard::{HISTORY_MARKS, SECRET_MARKS};

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain(std::iter::once(0)).collect()
    }
    fn target(vault: &str) -> Vec<u16> {
        wide(&format!("{} {vault}", super::SERVICE))
    }

    pub struct Keys;
    impl KeyStore for Keys {
        fn available(&self) -> bool {
            true
        }
        fn get(&self, vault: &str) -> Result<Option<Key>> {
            let mut found: *mut CREDENTIALW = std::ptr::null_mut();
            // SAFETY: a NUL-terminated name; Windows allocates the result, which is wiped and
            // freed here after its bytes are copied out.
            unsafe {
                if CredReadW(target(vault).as_ptr(), CRED_TYPE_GENERIC, 0, &mut found) == 0 {
                    return match GetLastError() {
                        ERROR_NOT_FOUND => Ok(None),
                        _ => Err(AppError::io(
                            "Windows Credential Manager did not answer. Try again.",
                        )),
                    };
                }
                if (*found).CredentialBlob.is_null() {
                    CredFree(found.cast());
                    return Ok(None);
                }
                let blob = std::slice::from_raw_parts_mut(
                    (*found).CredentialBlob,
                    (*found).CredentialBlobSize as usize,
                );
                let key = (blob.len() == 32).then(|| {
                    let mut key: Key = Box::new(Zeroizing::new([0; 32]));
                    key.copy_from_slice(blob);
                    key
                });
                blob.zeroize();
                CredFree(found.cast());
                Ok(key)
            }
        }
        fn set(&self, vault: &str, key: &Key) -> Result<()> {
            let (mut name, mut user) = (target(vault), wide("Pluto"));
            let mut blob = Zeroizing::new(key.to_vec());
            let credential = CREDENTIALW {
                Type: CRED_TYPE_GENERIC,
                TargetName: name.as_mut_ptr(),
                CredentialBlobSize: blob.len() as u32,
                CredentialBlob: blob.as_mut_ptr(),
                // This PC and this Windows account; never sent to other PCs.
                Persist: CRED_PERSIST_LOCAL_MACHINE,
                UserName: user.as_mut_ptr(),
                ..Default::default()
            };
            // SAFETY: every pointer in `credential` outlives the call.
            if unsafe { CredWriteW(&credential, 0) } == 0 {
                return Err(AppError::io(
                    "Windows Credential Manager did not keep the vault's key. You can set a vault password instead.",
                ));
            }
            Ok(())
        }
        fn delete(&self, vault: &str) -> Result<()> {
            // SAFETY: a NUL-terminated name.
            let failed = unsafe {
                CredDeleteW(target(vault).as_ptr(), CRED_TYPE_GENERIC, 0) == 0
                    && GetLastError() != ERROR_NOT_FOUND
            };
            if failed {
                return Err(AppError::io(
                    "Windows Credential Manager did not delete the vault's key.",
                ));
            }
            Ok(())
        }
    }

    const CF_UNICODETEXT: u32 = 13;

    /// The clipboard, open for as long as this lives. Another program may hold it for a moment.
    struct Open;
    impl Open {
        fn now() -> Option<Self> {
            for _ in 0..10 {
                // SAFETY: closed again in Drop.
                if unsafe { OpenClipboard(std::ptr::null_mut()) } != 0 {
                    return Some(Self);
                }
                std::thread::sleep(std::time::Duration::from_millis(20));
            }
            None
        }
        fn put(&self, format: u32, bytes: &[u8]) -> bool {
            if format == 0 {
                return false;
            }
            // SAFETY: the memory is sized for `bytes`, filled while locked, and handed to the
            // clipboard, which then owns it; wiped and freed only if the clipboard refused it.
            unsafe {
                let h = GlobalAlloc(GMEM_MOVEABLE, bytes.len());
                if h.is_null() {
                    return false;
                }
                let p = GlobalLock(h).cast::<u8>();
                if !p.is_null() {
                    std::ptr::copy_nonoverlapping(bytes.as_ptr(), p, bytes.len());
                    GlobalUnlock(h);
                    if !SetClipboardData(format, h as HANDLE).is_null() {
                        return true;
                    }
                    let p = GlobalLock(h).cast::<u8>();
                    if !p.is_null() {
                        std::slice::from_raw_parts_mut(p, bytes.len()).zeroize();
                        GlobalUnlock(h);
                    }
                }
                GlobalFree(h);
                false
            }
        }
        fn holds(&self, text: &str) -> bool {
            // SAFETY: the handle belongs to the clipboard and is only read while it is open and
            // locked, never past the size Windows gives for it.
            unsafe {
                if IsClipboardFormatAvailable(CF_UNICODETEXT) == 0 {
                    return false;
                }
                let h = GetClipboardData(CF_UNICODETEXT);
                if h.is_null() {
                    return false;
                }
                let p = GlobalLock(h).cast::<u16>();
                if p.is_null() {
                    return false;
                }
                let all = std::slice::from_raw_parts(p, GlobalSize(h) / 2);
                let end = all.iter().position(|c| *c == 0).unwrap_or(all.len());
                let same = all[..end].iter().copied().eq(text.encode_utf16());
                GlobalUnlock(h);
                same
            }
        }
        fn empty(&self) -> bool {
            // SAFETY: the clipboard is open.
            unsafe { EmptyClipboard() != 0 }
        }
    }
    impl Drop for Open {
        fn drop(&mut self) {
            // SAFETY: opened in `now`.
            unsafe { CloseClipboard() };
        }
    }

    pub struct Clip;
    impl SecretClipboard for Clip {
        fn put(&self, text: &str) -> Result<()> {
            let busy = || AppError::conflict("Another program is using the clipboard. Try again.");
            let mut utf16 = Zeroizing::new(Vec::with_capacity(text.len() * 2 + 2));
            for unit in text.encode_utf16().chain(std::iter::once(0)) {
                utf16.extend(unit.to_ne_bytes());
            }
            let open = Open::now().ok_or_else(busy)?;
            // The marks go on first: a copy without them must never be there, even for a moment.
            let done = open.empty()
                && SECRET_MARKS
                    .iter()
                    .chain(&HISTORY_MARKS)
                    .all(|mark| open.put(format(mark), &0u32.to_ne_bytes()))
                && open.put(CF_UNICODETEXT, &utf16);
            if !done {
                open.empty();
                return Err(busy());
            }
            Ok(())
        }
        fn clear_if(&self, text: &str) -> Cleared {
            let Some(open) = Open::now() else {
                return Cleared::Busy;
            };
            if !open.holds(text) {
                return Cleared::NotOurs;
            }
            if open.empty() {
                Cleared::Yes
            } else {
                Cleared::Busy
            }
        }
    }

    /// Whether this Windows session is locked. Unknown counts as not locked: the time limit
    /// still applies.
    pub fn screen_locked() -> bool {
        let mut buffer: windows_sys::core::PWSTR = std::ptr::null_mut();
        let mut size = 0u32;
        // SAFETY: Windows allocates the buffer; it is read only if it is big enough, then freed.
        unsafe {
            if WTSQuerySessionInformationW(
                WTS_CURRENT_SERVER_HANDLE,
                WTS_CURRENT_SESSION,
                WTSSessionInfoEx,
                &mut buffer,
                &mut size,
            ) == 0
                || buffer.is_null()
            {
                return false;
            }
            let locked = size as usize >= std::mem::size_of::<WTSINFOEXW>() && {
                let info = std::ptr::read_unaligned(buffer.cast::<WTSINFOEXW>());
                info.Level == 1
                    && info.Data.WTSInfoExLevel1.SessionFlags == WTS_SESSIONSTATE_LOCK as i32
            };
            WTSFreeMemory(buffer.cast());
            locked
        }
    }

    static BEFORE_SLEEP: std::sync::OnceLock<Box<dyn Fn() + Send + Sync>> =
        std::sync::OnceLock::new();

    unsafe extern "system" fn power_changed(
        _context: *const core::ffi::c_void,
        event: u32,
        _setting: *const core::ffi::c_void,
    ) -> u32 {
        if event == PBT_APMSUSPEND {
            if let Some(work) = BEFORE_SLEEP.get() {
                work();
            }
        }
        0
    }

    /// Run this just before the PC sleeps, so the key is not in the memory Windows may save.
    pub fn before_sleep(work: impl Fn() + Send + Sync + 'static) {
        if BEFORE_SLEEP.set(Box::new(work)).is_err() {
            return;
        }
        let recipient = DEVICE_NOTIFY_SUBSCRIBE_PARAMETERS {
            Callback: Some(power_changed),
            Context: std::ptr::null_mut(),
        };
        let mut handle: *mut core::ffi::c_void = std::ptr::null_mut();
        // SAFETY: Windows copies `recipient`; the callback is a plain function that lives as long
        // as the program, and the registration is kept until the program ends.
        unsafe {
            PowerRegisterSuspendResumeNotification(
                DEVICE_NOTIFY_CALLBACK,
                (&raw const recipient).cast_mut().cast(),
                &mut handle,
            );
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        /// Runs on a real Windows (CI): every mark is there, and only our own copy is taken off.
        #[test]
        fn a_copy_is_marked_and_cleared_only_while_it_is_still_ours() {
            if Open::now().is_none() {
                return; // a build machine without a desktop has no clipboard
            }
            Clip.put("first\u{1F511}").unwrap();
            for mark in SECRET_MARKS.iter().chain(&HISTORY_MARKS) {
                // SAFETY: only asks whether a format is there.
                assert!(
                    unsafe { IsClipboardFormatAvailable(format(mark)) } != 0,
                    "{mark}"
                );
            }
            assert!(matches!(Clip.clear_if("second"), Cleared::NotOurs));
            assert!(matches!(Clip.clear_if("first\u{1F511}"), Cleared::Yes));
            assert!(matches!(Clip.clear_if("first\u{1F511}"), Cleared::NotOurs));
        }

        /// Runs on a real Windows (CI): the key survives the round trip and is really deleted.
        #[test]
        fn credential_manager_keeps_and_deletes_a_key() {
            let name = format!("test {}", std::process::id());
            let key: Key = Box::new(Zeroizing::new([7; 32]));
            if Keys.set(&name, &key).is_err() {
                return; // a build machine without a signed-in user has no Credential Manager
            }
            assert_eq!(**Keys.get(&name).unwrap().unwrap(), [7; 32]);
            Keys.delete(&name).unwrap();
            assert!(Keys.get(&name).unwrap().is_none());
            Keys.delete(&name).unwrap();
            let _ = screen_locked();
        }
    }
}

#[cfg(target_os = "macos")]
mod os {
    use core_foundation::base::{CFType, TCFType};
    use core_foundation::boolean::CFBoolean;
    use core_foundation::dictionary::{CFDictionary, CFDictionaryRef};
    use core_foundation::string::CFString;
    use objc2_app_kit::{NSPasteboard, NSPasteboardContentsOptions, NSPasteboardTypeString};
    use objc2_foundation::NSString;
    use pluto_core::error::{AppError, Result};
    use pluto_core::vault::clip::{Cleared, SecretClipboard};
    use pluto_core::vault::{Key, KeyStore};
    use security_framework::passwords::{
        delete_generic_password, get_generic_password, set_generic_password,
    };
    use zeroize::Zeroizing;

    const NOT_FOUND: i32 = -25300; // errSecItemNotFound

    pub struct Keys;
    impl KeyStore for Keys {
        fn available(&self) -> bool {
            true
        }
        fn get(&self, vault: &str) -> Result<Option<Key>> {
            match get_generic_password(super::SERVICE, vault) {
                Ok(bytes) => {
                    let bytes = Zeroizing::new(bytes);
                    Ok((bytes.len() == 32).then(|| {
                        let mut key: Key = Box::new(Zeroizing::new([0; 32]));
                        key.copy_from_slice(&bytes);
                        key
                    }))
                }
                Err(e) if e.code() == NOT_FOUND => Ok(None),
                Err(_) => Err(AppError::io(
                    "The Mac's Keychain did not give Pluto the vault's key. Allow it when macOS asks, then try again.",
                )),
            }
        }
        fn set(&self, vault: &str, key: &Key) -> Result<()> {
            set_generic_password(super::SERVICE, vault, key.as_slice()).map_err(|_| {
                AppError::io(
                    "The Mac's Keychain did not keep the vault's key. You can set a vault password instead.",
                )
            })
        }
        fn delete(&self, vault: &str) -> Result<()> {
            match delete_generic_password(super::SERVICE, vault) {
                Err(e) if e.code() != NOT_FOUND => Err(AppError::io(
                    "The Mac's Keychain did not delete the vault's key.",
                )),
                _ => Ok(()),
            }
        }
    }

    pub struct Clip;
    impl SecretClipboard for Clip {
        fn put(&self, text: &str) -> Result<()> {
            let board = NSPasteboard::generalPasteboard();
            // This Mac only: not the shared clipboard of an iPhone or another Mac.
            board.prepareForNewContentsWithOptions(NSPasteboardContentsOptions::CurrentHostOnly);
            // What clipboard managers on the Mac look for (nspasteboard.org).
            let marked = [
                "org.nspasteboard.ConcealedType",
                "org.nspasteboard.TransientType",
            ]
            .iter()
            .all(|t| board.setString_forType(&NSString::from_str(""), &NSString::from_str(t)));
            // SAFETY: a constant AppKit exports.
            let kind = unsafe { NSPasteboardTypeString };
            if marked && board.setString_forType(&NSString::from_str(text), kind) {
                return Ok(());
            }
            board.clearContents();
            Err(AppError::conflict(
                "Another program is using the clipboard. Try again.",
            ))
        }
        fn clear_if(&self, text: &str) -> Cleared {
            let board = NSPasteboard::generalPasteboard();
            // SAFETY: a constant AppKit exports.
            let kind = unsafe { NSPasteboardTypeString };
            if board
                .stringForType(kind)
                .is_some_and(|now| now.to_string() == text)
            {
                board.clearContents();
                return Cleared::Yes;
            }
            Cleared::NotOurs
        }
    }

    #[link(name = "ApplicationServices", kind = "framework")]
    extern "C" {
        fn CGSessionCopyCurrentDictionary() -> CFDictionaryRef;
    }

    pub fn screen_locked() -> bool {
        // SAFETY: a "Copy" function: the result, if any, is ours to release, which the wrapper does.
        let session: CFDictionary<CFString, CFType> = unsafe {
            let raw = CGSessionCopyCurrentDictionary();
            if raw.is_null() {
                return false;
            }
            TCFType::wrap_under_create_rule(raw)
        };
        session
            .find(CFString::from_static_string("CGSSessionScreenIsLocked"))
            .and_then(|v| v.downcast::<CFBoolean>())
            .is_some_and(Into::into)
    }

    /// Not on the Mac yet: there the vault locks when it wakes, before anything can use it.
    pub fn before_sleep(_work: impl Fn() + Send + Sync + 'static) {}
}

#[cfg(not(any(windows, target_os = "macos")))]
mod os {
    use pluto_core::error::{AppError, Result};
    use pluto_core::vault::clip::{Cleared, SecretClipboard};
    use pluto_core::vault::{Key, KeyStore};

    fn no() -> AppError {
        AppError::conflict("Pluto can do this on Windows and macOS only.")
    }

    pub struct Keys;
    impl KeyStore for Keys {
        fn available(&self) -> bool {
            false
        }
        fn get(&self, _vault: &str) -> Result<Option<Key>> {
            Ok(None)
        }
        fn set(&self, _vault: &str, _key: &Key) -> Result<()> {
            Err(no())
        }
        fn delete(&self, _vault: &str) -> Result<()> {
            Ok(())
        }
    }

    pub struct Clip;
    impl SecretClipboard for Clip {
        fn put(&self, _text: &str) -> Result<()> {
            Err(no())
        }
        fn clear_if(&self, _text: &str) -> Cleared {
            Cleared::NotOurs
        }
    }

    pub fn screen_locked() -> bool {
        false
    }
    pub fn before_sleep(_work: impl Fn() + Send + Sync + 'static) {}
}
