/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

//! Business logic for the crash reporter.

use crate::std::{
    ffi::OsStr,
    path::Path,
    process::Command,
    sync::Arc,
};
use crate::{
    async_task::AsyncTask,
    config::Config,
    std,
    ui::{ReportCrashUI, ReportCrashUIState},
};
use anyhow::Context;

pub mod annotations;

const ISSUE_URL: &str = "https://github.com/demirgitbuh/pacbweb/issues/new";

/// The main crash reporting logic.
pub struct ReportCrash {
    config: Arc<Config>,
    extra: serde_json::Value,
    ui: Option<AsyncTask<ReportCrashUIState>>,
}

/// Open a folder or a web page with the default application of the system.
fn open_with_system(target: &OsStr) {
    let program = if cfg!(target_os = "windows") {
        "explorer"
    } else if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    if let Err(e) = Command::new(program).arg(target).spawn() {
        log::error!("failed to run {program}: {e}");
    }
}

pub fn sha256_hash_file(path: &Path) -> crate::std::io::Result<String> {
    let hash = {
        use sha2::{Digest, Sha256};
        let mut file = std::fs::File::open(path)?;
        let mut hasher = Sha256::new();
        std::io::copy(&mut file, &mut hasher)?;
        hasher.finalize()
    };

    let mut s = String::with_capacity(hash.len() * 2);
    for byte in hash {
        use crate::std::fmt::Write;
        write!(s, "{:02x}", byte).unwrap();
    }

    Ok(s)
}

impl ReportCrash {
    pub fn new(config: Arc<Config>, extra: serde_json::Value) -> Self {
        ReportCrash {
            config,
            extra,
            ui: None,
        }
    }

    /// Returns whether to keep the crash files. They always stay on this computer, where
    /// `about:crashes` lists them.
    pub fn run(mut self) -> anyhow::Result<bool> {
        self.set_log_file();
        self.set_extra_context();
        let hash = self.compute_minidump_hash();
        if let Err(e) = self.update_events_file(hash.as_deref()) {
            log::warn!("failed to update events file: {e:#}");
        }
        if let Err(e) = self.update_extra_file(&self.extra) {
            log::warn!("failed to update extra file: {e:#}");
        }

        if !self.config.auto_submit {
            self.run_ui();
        }

        Ok(true)
    }

    /// Set the log file based on the current configured paths.
    ///
    /// This is the earliest that this can occur as the configuration data dir may be set based on
    /// fields in the extra file.
    fn set_log_file(&self) {
        if let Some(log_target) = &self.config.log_target {
            log_target.set_file(&self.config.data_dir().join("submit.log"));
        }
    }

    /// Set the process type and crash time, if not already set.
    ///
    /// NOTE: this assumes that the crashreporter client (in the default mode) is only used to send
    /// main process crashes.
    fn set_extra_context(&mut self) {
        let Some(obj) = self.extra.as_object_mut() else {
            log::error!("expected extra data to be an object");
            return;
        };
        obj.entry("ProcessType").or_insert("main".into());
        if !obj.contains_key("CrashTime") {
            if let Ok(time) = crate::std::time::SystemTime::now()
                .duration_since(crate::std::time::SystemTime::UNIX_EPOCH)
            {
                obj.insert("CrashTime".into(), time.as_secs().to_string().into());
            }
        }
    }

    /// Compute the SHA256 hash of the minidump file contents, set it in the extra file, and return
    /// it as a hex string.
    fn compute_minidump_hash(&mut self) -> Option<String> {
        match sha256_hash_file(self.config.dump_file()) {
            Ok(hash) => {
                self.extra["MinidumpSha256Hash"] = hash.clone().into();
                Some(hash)
            }
            Err(e) => {
                log::warn!("failed to compute minidump hash: {e:#}");
                None
            }
        }
    }

    /// Update the events file with information about the crash ping, minidump hash, and
    /// stacktraces.
    fn update_events_file(&self, minidump_hash: Option<&str>) -> anyhow::Result<()> {
        use crate::std::io::{BufRead, Error, ErrorKind, Write};
        struct EventsFile {
            event_version: String,
            time: String,
            uuid: String,
            pub data: serde_json::Value,
        }

        impl EventsFile {
            pub fn parse(mut reader: impl BufRead) -> std::io::Result<Self> {
                let mut lines = (&mut reader).lines();

                let mut read_field = move |name: &str| -> std::io::Result<String> {
                    lines.next().transpose()?.ok_or_else(|| {
                        Error::new(ErrorKind::InvalidData, format!("missing {name} field"))
                    })
                };

                let event_version = read_field("event version")?;
                let time = read_field("time")?;
                let uuid = read_field("uuid")?;
                let data = serde_json::from_reader(reader)?;
                Ok(EventsFile {
                    event_version,
                    time,
                    uuid,
                    data,
                })
            }

            pub fn write(&self, mut writer: impl Write) -> std::io::Result<()> {
                writeln!(writer, "{}", self.event_version)?;
                writeln!(writer, "{}", self.time)?;
                writeln!(writer, "{}", self.uuid)?;
                serde_json::to_writer(writer, &self.data)?;
                Ok(())
            }
        }

        let Some(events_dir) = &self.config.events_dir else {
            log::warn!("not updating the events file; no events directory configured");
            return Ok(());
        };

        let event_path = events_dir.join(self.config.local_dump_id().as_ref());

        // Read events file.
        let file = std::fs::File::open(&event_path)
            .with_context(|| format!("failed to open event file at {}", event_path.display()))?;

        let mut events_file =
            EventsFile::parse(std::io::BufReader::new(file)).with_context(|| {
                format!(
                    "failed to parse events file contents in {}",
                    event_path.display()
                )
            })?;

        // Update events file fields.
        if let Some(hash) = minidump_hash {
            events_file.data["MinidumpSha256Hash"] = hash.into();
        }
        events_file.data["StackTraces"] = self.extra["StackTraces"].clone();

        // Write altered events file.
        let file = std::fs::File::create(&event_path).with_context(|| {
            format!("failed to truncate event file at {}", event_path.display())
        })?;

        events_file
            .write(file)
            .with_context(|| format!("failed to write event file at {}", event_path.display()))
    }

    /// Restart the program.
    fn restart_process(&self) {
        self.config.restart_process();
    }

    /// Run the crash reporting UI.
    fn run_ui(&mut self) {
        use crate::std::{sync::mpsc, thread};

        let (logic_send, logic_recv) = mpsc::channel();
        let logic_remote_queue = AsyncTask::new(move |f| {
            // This is best-effort: ignore errors.
            let _ = logic_send.send(f);
        });

        let crash_ui = ReportCrashUI::new(self.config.clone(), logic_remote_queue.weak());

        // Set the UI remote queue.
        let crash_ui_async_task = crash_ui.async_task();
        struct PanicHandler(AsyncTask<ReportCrashUIState>);
        impl Drop for PanicHandler {
            fn drop(&mut self) {
                self.0.push(|_| panic!("logic thread panicked"));
            }
        }
        let logic_panic_handler = PanicHandler(crash_ui_async_task.weak());
        self.ui = Some(crash_ui_async_task);

        // Spawn a separate thread to handle all interactions with `self`. This prevents blocking
        // the UI for any reason.

        // Use a barrier to ensure both threads are live before either starts (ensuring they
        // can immediately queue work for each other).
        let barrier = std::sync::Barrier::new(2);
        let barrier = &barrier;
        thread::scope(move |s| {
            // Move `logic_remote_queue` into this scope so that it will drop when the scope
            // completes (which will drop the `mpsc::Sender` and cause the logic thread to complete
            // and join when the UI finishes so the scope can exit).
            let _logic_remote_queue = logic_remote_queue;
            s.spawn(move || {
                let _logic_panic_handler = logic_panic_handler;
                barrier.wait();
                while let Ok(f) = logic_recv.recv() {
                    f(self);
                }

                // Clear the UI remote queue, using it after this point is an error. This also
                // prevents the panic handler from engaging.
                //
                // NOTE we do this here because the compiler can't reason about `self` being safely
                // accessible after `thread::scope` returns. This is effectively the same result
                // since the above loop will only exit when `logic_send` is dropped at the end of
                // the scope.
                self.ui = None;
            });

            barrier.wait();
            crash_ui.run()
        });
    }

    /// Overwrite the extra file with the given content.
    fn update_extra_file(&self, content: &serde_json::Value) -> anyhow::Result<()> {
        let Some(path) = self.config.extra_file() else {
            return Ok(());
        };
        let f = std::fs::File::create(&path)
            .with_context(|| format!("failed to truncate {}", path.display().to_string()))?;
        serde_json::to_writer(f, content)
            .with_context(|| format!("failed to overwrite {}", path.display().to_string()))
    }
}

// These methods may interact with `self.ui`.
impl ReportCrash {
    /// Update the submission details shown in the UI.
    pub fn update_details(&self) {
        use crate::std::fmt::Write;

        let mut details = String::new();
        let mut entries: Vec<_> = self
            .extra
            .as_object()
            .into_iter()
            .flatten()
            .filter(|(k, _)| annotations::send_in_report(k))
            .collect();
        entries.sort_unstable_by_key(|(k, _)| *k);
        for (key, value) in entries {
            let _ = write!(details, "{key}: ");
            if let Some(v) = value.as_str() {
                details.push_str(v);
            } else {
                match serde_json::to_string(value) {
                    Ok(s) => details.push_str(&s),
                    Err(e) => {
                        let _ = write!(details, "<serialization error: {e}>");
                    }
                }
            }
            let _ = writeln!(details);
        }
        self.ui().push(move |ui| *ui.details.borrow_mut() = details);
    }

    /// Show the crash files in the file manager.
    pub fn open_folder(&self) {
        if let Some(folder) = self.config.dump_file().parent() {
            open_with_system(folder.as_ref());
        }
    }

    /// Open an empty issue. No crash data is attached or put in the address.
    pub fn open_issue(&self) {
        open_with_system(ISSUE_URL.as_ref());
    }

    /// Restart the application.
    pub fn restart(&self) {
        self.restart_process();
        self.quit();
    }

    pub fn quit(&self) {
        self.ui().push(|r| r.close_window.fire(&()));
    }

    fn ui(&self) -> &AsyncTask<ReportCrashUIState> {
        self.ui.as_ref().expect("UI remote queue missing")
    }
}
