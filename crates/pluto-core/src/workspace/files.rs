//! Reading a project's own files. Their contents are untrusted: only named files directly in the
//! project's folder, only ordinary files, never more than a set size.

use std::fs::{self, File};
use std::io::Read;
use std::path::Path;

/// Bigger files are not read (a lock file or a log is not what we are looking for).
pub const MAX_BYTES: u64 = 512 * 1024;

/// The text of `folder/name`. `None` if it isn't there, isn't an ordinary file (a link, a pipe,
/// a folder), is too big or isn't text.
pub fn read_small(folder: &Path, name: &str) -> Option<String> {
    debug_assert!(!name.contains(['/', '\\']), "only files in the folder");
    let path = folder.join(name);
    let meta = fs::symlink_metadata(&path).ok()?;
    if !meta.file_type().is_file() || meta.len() > MAX_BYTES {
        return None;
    }
    let mut text = Vec::new();
    // The size is checked again while reading: the file may have grown since.
    File::open(&path)
        .ok()?
        .take(MAX_BYTES + 1)
        .read_to_end(&mut text)
        .ok()?;
    if text.len() as u64 > MAX_BYTES {
        return None;
    }
    let text = String::from_utf8(text).ok()?;
    Some(
        text.strip_prefix('\u{FEFF}')
            .map(str::to_owned)
            .unwrap_or(text),
    )
}

pub fn is_file(folder: &Path, name: &str) -> bool {
    fs::symlink_metadata(folder.join(name)).is_ok_and(|m| m.file_type().is_file())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_small_ordinary_text_files_only() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("a"), "\u{FEFF}hi").unwrap();
        fs::write(dir.path().join("big"), vec![b'x'; MAX_BYTES as usize + 1]).unwrap();
        fs::write(dir.path().join("binary"), [0xff, 0xfe, 0x00]).unwrap();
        fs::create_dir(dir.path().join("folder")).unwrap();
        assert_eq!(read_small(dir.path(), "a").as_deref(), Some("hi"));
        for name in ["big", "binary", "folder", "missing"] {
            assert_eq!(read_small(dir.path(), name), None, "{name}");
        }
        assert!(is_file(dir.path(), "a") && !is_file(dir.path(), "folder"));
    }

    #[cfg(unix)]
    #[test]
    fn a_link_out_of_the_folder_is_not_followed() {
        let dir = tempfile::tempdir().unwrap();
        let outside = tempfile::NamedTempFile::new().unwrap();
        fs::write(outside.path(), "secret").unwrap();
        std::os::unix::fs::symlink(outside.path(), dir.path().join("package.json")).unwrap();
        assert_eq!(read_small(dir.path(), "package.json"), None);
        assert!(!is_file(dir.path(), "package.json"));
    }
}
