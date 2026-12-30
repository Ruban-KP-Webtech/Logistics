-- ============================================================================
-- Lead follow-up reminder log — one row per lead per day a reminder was sent.
-- The UNIQUE key (leadId, reminderDate) is what stops a lead being mailed twice
-- on the same day, even if the server restarts or two copies of it run.
--   mysql -u root -p navami_new < 2026-11-12_lead_followup_reminders.sql   (safe to re-run)
-- ============================================================================
CREATE TABLE IF NOT EXISTS lead_followup_reminders (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  leadId        INT NOT NULL,
  employeeId    INT NULL,
  reminderDate  DATE NOT NULL,
  email         VARCHAR(255) NULL,
  sentAt        DATETIME NULL,
  createdAt     DATETIME NOT NULL,
  updatedAt     DATETIME NOT NULL,
  UNIQUE KEY uq_lead_reminder_day (leadId, reminderDate),
  KEY idx_reminder_date (reminderDate)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
