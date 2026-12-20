-- Additive, non-destructive performance and cleanup indexes (audit M-05, H-08).
CREATE INDEX IF NOT EXISTS mail_outbox_pending
  ON medora.mail_outbox(available_at)
  WHERE sent_at IS NULL;

CREATE INDEX IF NOT EXISTS login_attempts_expiry
  ON medora.login_attempts(expires_at);

CREATE INDEX IF NOT EXISTS accounts_username_c
  ON medora.accounts(username COLLATE "C");

CREATE INDEX IF NOT EXISTS challenges_email
  ON medora.challenges(email);

CREATE INDEX IF NOT EXISTS families_creator
  ON medora.families(creator);

CREATE INDEX IF NOT EXISTS water_grants_viewer
  ON medora.water_grants(viewer);

CREATE INDEX IF NOT EXISTS reminder_devices_linked_owner
  ON medora.reminder_devices((split_part(values->'state'->'link'->>'owner', '.', 1)))
  WHERE values->'state'->'link'->>'owner' IS NOT NULL;
