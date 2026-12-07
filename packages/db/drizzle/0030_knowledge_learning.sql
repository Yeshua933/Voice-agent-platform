-- Knowledge plan K4: a weekly summary email (on), and a business may share its caller questions, with no caller or call details,
-- to improve the templates for its type of business. Off unless the business turns it on.
INSERT INTO features (key, name, description, stage, default_enabled, killable) VALUES
  ('knowledge_share', 'Share anonymized questions', 'The business shares its caller questions, with no caller or call details, to improve templates for its type of business.', 'ready', false, true),
  ('knowledge_weekly', 'Weekly question summary', 'A weekly email to the owners with the caller-question topics that still need an answer.', 'ready', true, true)
ON CONFLICT (key) DO NOTHING;
