INSERT INTO features (key, name, description, stage, default_enabled, killable) VALUES
  ('ai_assistant', 'AI screen assistant', 'Context-aware copilot that understands the active screen, UI layout, and data, and can navigate or propose safe actions (off by default for clients).', 'beta', false, true)
ON CONFLICT (key) DO NOTHING;
