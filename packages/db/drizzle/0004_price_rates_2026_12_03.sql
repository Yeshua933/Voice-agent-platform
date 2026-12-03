-- Price rates added for cost capture (I5). List prices from OpenAI's model and pricing
-- pages, checked 2026-12-03. A migration (not the seed) so existing databases get them.
-- gpt-4o-mini-transcribe is marked Deprecated by OpenAI; kept so a call made with it can be priced.
INSERT INTO price_rates (provider, sku, unit, usd_per_unit, effective_from, source_url) VALUES
  ('openai', 'gpt-realtime-2.1-mini/audio_input_cached', '1M tokens', 0.3, '2026-12-02', 'https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini'),
  ('openai', 'gpt-realtime-2.1-mini/text_input_cached', '1M tokens', 0.06, '2026-12-02', 'https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini'),
  ('openai', 'gpt-realtime-whisper/audio_duration', 'minute', 0.017, '2026-12-02', 'https://developers.openai.com/api/docs/models/gpt-realtime-whisper'),
  ('openai', 'gpt-4o-mini-transcribe/audio_input', '1M tokens', 1.25, '2026-12-02', 'https://developers.openai.com/api/docs/models/gpt-4o-mini-transcribe'),
  ('openai', 'gpt-4o-mini-transcribe/text_output', '1M tokens', 5, '2026-12-02', 'https://developers.openai.com/api/docs/models/gpt-4o-mini-transcribe')
ON CONFLICT (provider, sku, effective_from) DO NOTHING;
