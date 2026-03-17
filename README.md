# Test task

## Run

Create .env and set OPENAI_API_KEY to generate coach messages.

`bun install`
`bun start`

## Notes

This version design for finished telemetry processing, realtime data will require different approach for filtering, so the storage resets every /ingest call.

OPENAI_API_KEY is not required,. If not present, placeholder coach message will be displayed.
