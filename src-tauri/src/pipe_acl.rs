//! The assistant pipe's access list (security review 2026-12-04, item 2). Without one, Windows
//! gives a named pipe its default list, which lets other accounts on the PC open it for reading.
//! Pluto's pipe now allows only the signed-in user and the system account (`D:P` = protected, no
//! inherited entries). The per-run token stays as the second lock.

/// The SDDL text for "this user and SYSTEM, full access; nobody else".
#[cfg_attr(not(windows), allow(dead_code))]
pub fn sddl_for(user_sid: &str) -> Option<String> {
    sddl_with(user_sid, "GA")
}

/// The same for a file. Files have their own name for "full access".
#[cfg_attr(not(windows), allow(dead_code))]
fn file_sddl_for(user_sid: &str) -> Option<String> {
    sddl_with(user_sid, "FA")
}

fn sddl_with(user_sid: &str, all: &str) -> Option<String> {
    let ok = user_sid.starts_with("S-1-")
        && user_sid[4..]
            .chars()
            .all(|c| c.is_ascii_digit() || c == '-');
    ok.then(|| format!("D:P(A;;{all};;;{user_sid})(A;;{all};;;SY)"))
}

/// Make a file readable by this user only (and the system). Used for a `.env` Pluto writes.
/// On Unix the file is created that way already.
#[cfg(not(windows))]
pub fn only_me(_file: &std::path::Path) -> std::io::Result<()> {
    Ok(())
}

#[cfg(windows)]
pub use win::{only_me, PipeSecurity};

#[cfg(windows)]
mod win {
    use windows_sys::Win32::Foundation::{CloseHandle, LocalFree, HANDLE};
    use windows_sys::Win32::Security::Authorization::{
        ConvertSidToStringSidW, ConvertStringSecurityDescriptorToSecurityDescriptorW,
        SDDL_REVISION_1,
    };
    use windows_sys::Win32::Security::{
        GetTokenInformation, SetFileSecurityW, TokenUser, DACL_SECURITY_INFORMATION,
        PSECURITY_DESCRIPTOR, SECURITY_ATTRIBUTES, TOKEN_QUERY, TOKEN_USER,
    };
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

    /// A security descriptor that lives as long as the listener; freed on drop.
    pub struct PipeSecurity {
        descriptor: PSECURITY_DESCRIPTOR,
        attrs: SECURITY_ATTRIBUTES,
    }

    // SAFETY: the descriptor is plain memory owned by this value, only read by CreateNamedPipe.
    unsafe impl Send for PipeSecurity {}
    unsafe impl Sync for PipeSecurity {}

    impl PipeSecurity {
        /// For the user Pluto runs as; `None` if Windows won't say who that is.
        pub fn current_user() -> Option<Self> {
            let descriptor = parse(&super::sddl_for(&user_sid()?)?)?;
            Some(Self {
                descriptor,
                attrs: SECURITY_ATTRIBUTES {
                    nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
                    lpSecurityDescriptor: descriptor,
                    bInheritHandle: 0,
                },
            })
        }

        /// The pointer tokio's `create_with_security_attributes_raw` takes.
        pub fn as_raw(&self) -> *mut core::ffi::c_void {
            (&raw const self.attrs).cast_mut().cast()
        }
    }

    impl Drop for PipeSecurity {
        fn drop(&mut self) {
            // SAFETY: allocated by ConvertStringSecurityDescriptorToSecurityDescriptorW.
            unsafe { LocalFree(self.descriptor) };
        }
    }

    /// The caller frees the result with LocalFree.
    fn parse(sddl: &str) -> Option<PSECURITY_DESCRIPTOR> {
        let sddl: Vec<u16> = sddl.encode_utf16().chain(std::iter::once(0)).collect();
        let mut descriptor: PSECURITY_DESCRIPTOR = std::ptr::null_mut();
        // SAFETY: NUL-terminated input; Windows allocates the output.
        let ok = unsafe {
            ConvertStringSecurityDescriptorToSecurityDescriptorW(
                sddl.as_ptr(),
                SDDL_REVISION_1,
                &mut descriptor,
                std::ptr::null_mut(),
            )
        };
        (ok != 0 && !descriptor.is_null()).then_some(descriptor)
    }

    pub fn only_me(file: &std::path::Path) -> std::io::Result<()> {
        use std::os::windows::ffi::OsStrExt;
        let descriptor = user_sid()
            .and_then(|sid| super::file_sddl_for(&sid))
            .and_then(|sddl| parse(&sddl))
            .ok_or_else(|| std::io::Error::other("Windows did not say who the user is"))?;
        let path: Vec<u16> = file
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        // SAFETY: a NUL-terminated path and a valid descriptor, freed right after.
        let result = unsafe {
            let ok = SetFileSecurityW(path.as_ptr(), DACL_SECURITY_INFORMATION, descriptor);
            let error = std::io::Error::last_os_error();
            LocalFree(descriptor);
            if ok == 0 {
                Err(error)
            } else {
                Ok(())
            }
        };
        result
    }

    fn user_sid() -> Option<String> {
        // SAFETY: the token handle is closed; the buffer is sized by the first call; the SID
        // string is freed with LocalFree.
        unsafe {
            let mut token: HANDLE = std::ptr::null_mut();
            if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
                return None;
            }
            let mut len = 0u32;
            GetTokenInformation(token, TokenUser, std::ptr::null_mut(), 0, &mut len);
            let mut buf = vec![0u64; (len as usize).div_ceil(8).max(1)];
            let got = GetTokenInformation(token, TokenUser, buf.as_mut_ptr().cast(), len, &mut len);
            CloseHandle(token);
            if got == 0 {
                return None;
            }
            let user = &*buf.as_ptr().cast::<TOKEN_USER>();
            let mut text: windows_sys::core::PWSTR = std::ptr::null_mut();
            if ConvertSidToStringSidW(user.User.Sid, &mut text) == 0 || text.is_null() {
                return None;
            }
            let mut n = 0usize;
            while *text.add(n) != 0 {
                n += 1;
            }
            let s = String::from_utf16_lossy(std::slice::from_raw_parts(text, n));
            LocalFree(text.cast());
            Some(s)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_this_user_and_system() {
        assert_eq!(
            sddl_for("S-1-5-21-1004336348-1177238915-682003330-1001").as_deref(),
            Some("D:P(A;;GA;;;S-1-5-21-1004336348-1177238915-682003330-1001)(A;;GA;;;SY)")
        );
        assert_eq!(
            sddl_for("S-1-5-21)(A;;GA;;;WD"),
            None,
            "nothing can be smuggled in"
        );
        assert_eq!(sddl_for(""), None);
        assert_eq!(
            file_sddl_for("S-1-5-21-1").as_deref(),
            Some("D:P(A;;FA;;;S-1-5-21-1)(A;;FA;;;SY)")
        );
        let file = tempfile::NamedTempFile::new().unwrap();
        only_me(file.path()).unwrap();
        std::fs::write(file.path(), "still ours").unwrap();
    }
}
