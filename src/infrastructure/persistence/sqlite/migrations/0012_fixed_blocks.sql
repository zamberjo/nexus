-- Weekly time that can't be planned (a daily, lunch). `weekdays` is a JSON list
-- of days, 0 is Monday; the times are minutes since midnight.
CREATE TABLE fixed_blocks (
  id           TEXT PRIMARY KEY,
  title        TEXT NOT NULL CHECK (length(trim(title)) > 0),
  weekdays     TEXT NOT NULL CHECK (json_valid(weekdays) AND json_array_length(weekdays) > 0),
  start_minute INTEGER NOT NULL CHECK (start_minute >= 0),
  end_minute   INTEGER NOT NULL CHECK (end_minute <= 1440 AND end_minute > start_minute),
  created_at   INTEGER NOT NULL
);
