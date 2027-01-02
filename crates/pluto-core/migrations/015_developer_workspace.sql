-- 015: the developer workspace (P5e): a project's setup steps and required software (FR-14), and
-- the NAMES of its environment variables and credentials with their dates (FR-118, FR-13, FR-119).
-- No secret value is ever stored here: values live only in vault.bin (VAULT_THREAT_MODEL.md).
-- A project is still just its name (projects.spaces), so these rows hold the name; '' = no project.
-- The runner owns the transaction and user_version.

CREATE TABLE setup_steps (
    id         TEXT PRIMARY KEY,
    project    TEXT NOT NULL CHECK (length(project) BETWEEN 1 AND 100),
    text       TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 200),
    -- One line: several lines pasted into a terminal run at once.
    command    TEXT CHECK (command IS NULL OR (length(command) BETWEEN 1 AND 500
                 AND instr(command, char(10)) = 0 AND instr(command, char(13)) = 0)),
    position   INTEGER NOT NULL,
    done_at    INTEGER,
    created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX idx_setup_steps_project ON setup_steps (project, position);

CREATE TABLE setup_tools (
    project    TEXT NOT NULL CHECK (length(project) BETWEEN 1 AND 100),
    tool       TEXT NOT NULL CHECK (length(tool) BETWEEN 1 AND 20),
    want       TEXT NOT NULL DEFAULT '' CHECK (length(want) <= 40),
    created_at INTEGER NOT NULL,
    PRIMARY KEY (project, tool)
) STRICT;

CREATE TABLE credentials (
    id          TEXT PRIMARY KEY,
    project     TEXT NOT NULL DEFAULT '' CHECK (length(project) <= 100),
    name        TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
    -- When its value was last stored; NULL = never.
    changed_at  INTEGER,
    rotate_by   TEXT CHECK (rotate_by IS NULL OR rotate_by GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    -- The reminder a week before rotate_by.
    reminder_id TEXT REFERENCES reminders(id) ON DELETE SET NULL,
    created_at  INTEGER NOT NULL,
    UNIQUE (project, name)
) STRICT;
CREATE INDEX idx_credentials_reminder ON credentials (reminder_id);
