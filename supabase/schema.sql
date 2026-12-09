-- Network Engineer CTF schema for PostgreSQL/Supabase.
-- Safe to run repeatedly in Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  supabase_user_id UUID UNIQUE,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  last_activity TEXT,
  level INTEGER DEFAULT 1,
  xp INTEGER DEFAULT 0,
  coins INTEGER DEFAULT 0,
  streak INTEGER DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS learning_paths (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  order_index INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS learning_path_stages (
  id BIGSERIAL PRIMARY KEY,
  learning_path_id BIGINT NOT NULL REFERENCES learning_paths(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'Network',
  accent TEXT NOT NULL DEFAULT '#22D3EE',
  order_index INTEGER NOT NULL,
  prerequisite_stage_id BIGINT REFERENCES learning_path_stages(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS missions (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  xp_reward INTEGER NOT NULL,
  category TEXT NOT NULL,
  stage INTEGER NOT NULL,
  stage_name TEXT NOT NULL,
  estimated_time TEXT NOT NULL,
  packet_tracer_file TEXT NOT NULL DEFAULT '',
  order_index INTEGER NOT NULL,
  incident_id TEXT NOT NULL,
  department TEXT NOT NULL,
  reported_time TEXT NOT NULL,
  priority TEXT NOT NULL,
  scenario_text TEXT NOT NULL,
  target_flag TEXT NOT NULL,
  topology_json TEXT NOT NULL,
  checklists_json TEXT NOT NULL,
  mission_number INTEGER,
  slug TEXT UNIQUE,
  estimated_minutes INTEGER,
  coin_reward INTEGER NOT NULL DEFAULT 500,
  status TEXT NOT NULL DEFAULT 'published',
  learning_path_id BIGINT REFERENCES learning_paths(id) ON DELETE SET NULL,
  learning_path_stage_id BIGINT REFERENCES learning_path_stages(id) ON DELETE SET NULL,
  path_order_index INTEGER,
  created_at TEXT,
  updated_at TEXT
);

-- Optional mission variants let one mission provide several lab scenarios.
-- Store only a SHA-256 digest for answer flags; never expose the answer in API reads.
CREATE TABLE IF NOT EXISTS variants (
  id BIGSERIAL PRIMARY KEY,
  mission_id BIGINT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  scenario_text TEXT NOT NULL DEFAULT '',
  flag_hash TEXT NOT NULL,
  topology_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  checklists_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (mission_id, name)
);

CREATE TABLE IF NOT EXISTS flags (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mission_id BIGINT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  variant_id BIGINT REFERENCES variants(id) ON DELETE SET NULL,
  submitted_flag_hash TEXT NOT NULL,
  is_correct BOOLEAN NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_variants_mission_active ON variants(mission_id, is_active);
CREATE INDEX IF NOT EXISTS idx_flags_user_submitted ON flags(user_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_flags_mission_submitted ON flags(mission_id, submitted_at DESC);

CREATE TABLE IF NOT EXISTS mission_tasks (
  id BIGSERIAL PRIMARY KEY,
  mission_id BIGINT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  task_type TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  is_enabled INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0, 1))
);

CREATE TABLE IF NOT EXISTS questions (
  id BIGSERIAL PRIMARY KEY,
  mission_id BIGINT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  correct_answer TEXT NOT NULL,
  root_cause TEXT NOT NULL,
  explanation TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hints (
  id BIGSERIAL PRIMARY KEY,
  mission_id BIGINT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  hint_order INTEGER NOT NULL,
  hint_text TEXT NOT NULL,
  xp_penalty INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS achievements (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT NOT NULL,
  category TEXT NOT NULL,
  condition_type TEXT NOT NULL DEFAULT 'mission_count',
  condition_value INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS assessment_questions (
  id BIGSERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  question TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  correct_answer TEXT NOT NULL,
  explanation TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assessments (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  assessment_type TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assessment_question_assignments (
  assessment_id BIGINT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  question_id BIGINT NOT NULL REFERENCES assessment_questions(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL,
  PRIMARY KEY (assessment_id, question_id)
);

CREATE TABLE IF NOT EXISTS user_progress (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mission_id BIGINT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  score INTEGER DEFAULT 0,
  xp_earned INTEGER DEFAULT 0,
  completed_at TEXT,
  UNIQUE (user_id, mission_id)
);

CREATE TABLE IF NOT EXISTS user_answers (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id BIGINT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  selected_answer TEXT NOT NULL,
  is_correct INTEGER NOT NULL CHECK (is_correct IN (0, 1)),
  UNIQUE (user_id, question_id)
);

CREATE TABLE IF NOT EXISTS user_hints (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hint_id BIGINT NOT NULL REFERENCES hints(id) ON DELETE CASCADE,
  used_at TEXT NOT NULL,
  UNIQUE (user_id, hint_id)
);

CREATE TABLE IF NOT EXISTS user_achievements (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id BIGINT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at TEXT NOT NULL,
  UNIQUE (user_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS assessment_results (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assessment_id BIGINT REFERENCES assessments(id) ON DELETE SET NULL,
  assessment_type TEXT NOT NULL,
  score INTEGER NOT NULL,
  total_questions INTEGER NOT NULL,
  correct_answers INTEGER,
  completed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

CREATE TABLE IF NOT EXISTS user_learning_sessions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mission_id BIGINT REFERENCES missions(id) ON DELETE SET NULL,
  session_type TEXT NOT NULL,
  started_at TEXT NOT NULL,
  last_activity_at TEXT NOT NULL,
  ended_at TEXT,
  active_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  entity_type TEXT,
  entity_id BIGINT,
  metadata TEXT,
  created_at TEXT NOT NULL
);

-- Keep the requested Logs entity as a stable read-compatible name for existing activity logs.
CREATE OR REPLACE VIEW logs WITH (security_invoker = true) AS SELECT * FROM activity_logs;

-- Browser clients use Supabase Auth only; all application data goes through the
-- Express API. With no client policies, anon/authenticated REST access is denied.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS packet_tracer_labs (
  id BIGSERIAL PRIMARY KEY,
  mission_id BIGINT NOT NULL UNIQUE REFERENCES missions(id) ON DELETE CASCADE,
  original_filename TEXT NOT NULL,
  stored_filename TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  uploaded_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

-- Upgrade the smaller legacy Supabase schema without dropping existing data.
ALTER TABLE users ADD COLUMN IF NOT EXISTS supabase_user_id UUID UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_activity TEXT;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS mission_number INTEGER;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS slug TEXT UNIQUE;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS estimated_minutes INTEGER;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS coin_reward INTEGER NOT NULL DEFAULT 500;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published';
ALTER TABLE missions ADD COLUMN IF NOT EXISTS learning_path_id BIGINT REFERENCES learning_paths(id) ON DELETE SET NULL;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS learning_path_stage_id BIGINT REFERENCES learning_path_stages(id) ON DELETE SET NULL;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS path_order_index INTEGER;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS created_at TEXT;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS updated_at TEXT;
ALTER TABLE mission_tasks ADD COLUMN IF NOT EXISTS is_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS condition_type TEXT NOT NULL DEFAULT 'mission_count';
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS condition_value INTEGER NOT NULL DEFAULT 1;
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS is_active INTEGER NOT NULL DEFAULT 1;
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS created_at TEXT;
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS updated_at TEXT;
ALTER TABLE assessment_results ADD COLUMN IF NOT EXISTS assessment_id BIGINT REFERENCES assessments(id) ON DELETE SET NULL;
ALTER TABLE assessment_results ADD COLUMN IF NOT EXISTS correct_answers INTEGER;

CREATE INDEX IF NOT EXISTS idx_missions_order ON missions(order_index);
CREATE INDEX IF NOT EXISTS idx_missions_admin_status ON missions(status, order_index);
CREATE INDEX IF NOT EXISTS idx_mission_tasks_order ON mission_tasks(mission_id, order_index);
CREATE INDEX IF NOT EXISTS idx_progress_user ON user_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_answers_user ON user_answers(user_id);
CREATE INDEX IF NOT EXISTS idx_learning_paths_status ON learning_paths(status, order_index);
CREATE INDEX IF NOT EXISTS idx_learning_path_stages_order ON learning_path_stages(learning_path_id, order_index);
CREATE INDEX IF NOT EXISTS idx_missions_learning_path_order ON missions(learning_path_id, learning_path_stage_id, path_order_index);
CREATE INDEX IF NOT EXISTS idx_assessments_type_active ON assessments(assessment_type, is_active);
CREATE INDEX IF NOT EXISTS idx_assessment_question_order ON assessment_question_assignments(assessment_id, order_index);
CREATE INDEX IF NOT EXISTS idx_assessment_results_assessment ON assessment_results(assessment_id, completed_at);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at ON auth_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_user ON user_learning_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_activity ON user_learning_sessions(last_activity_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_learning_sessions_one_open ON user_learning_sessions(user_id) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user ON activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_event ON activity_logs(event_type);
CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_expiry ON password_reset_tokens(expires_at);
CREATE INDEX IF NOT EXISTS idx_packet_tracer_labs_mission ON packet_tracer_labs(mission_id);

-- Competition rooms. These mirror the SQLite competition schema used by the
-- application server; browser clients never receive answer/flag secrets.
CREATE TABLE IF NOT EXISTS competition_rooms (
  id BIGSERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  mission_id BIGINT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  host_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','lobby','countdown','running','finished','cancelled')),
  duration_seconds INTEGER NOT NULL DEFAULT 1800 CHECK (duration_seconds > 0),
  started_at TEXT,
  ended_at TEXT,
  ended_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  end_reason TEXT,
  room_name TEXT,
  max_participants INTEGER CHECK (max_participants IS NULL OR max_participants > 0),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS competition_members (
  room_id BIGINT NOT NULL REFERENCES competition_rooms(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','finished','left')),
  finished_at TEXT,
  last_solved_at TEXT,
  correct_count INTEGER NOT NULL DEFAULT 0,
  hints_used INTEGER NOT NULL DEFAULT 0,
  is_bot INTEGER NOT NULL DEFAULT 0,
  elapsed_ms INTEGER,
  score INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (room_id,user_id)
);

CREATE TABLE IF NOT EXISTS competition_room_missions (
  room_id BIGINT NOT NULL REFERENCES competition_rooms(id) ON DELETE CASCADE,
  mission_id BIGINT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL,
  score_value INTEGER NOT NULL DEFAULT 1000 CHECK (score_value >= 0),
  PRIMARY KEY (room_id,mission_id)
);

CREATE TABLE IF NOT EXISTS competition_mission_solves (
  room_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  mission_id BIGINT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  solved_at TEXT NOT NULL,
  awarded_score INTEGER NOT NULL CHECK (awarded_score >= 0),
  PRIMARY KEY (room_id,user_id,mission_id),
  FOREIGN KEY (room_id,user_id) REFERENCES competition_members(room_id,user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS competition_bots (
  id BIGSERIAL PRIMARY KEY,
  room_id BIGINT NOT NULL REFERENCES competition_rooms(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy','medium','hard')),
  avatar TEXT NOT NULL DEFAULT 'router',
  status TEXT NOT NULL DEFAULT 'active',
  joined_at TEXT NOT NULL,
  finished_at TEXT,
  last_solved_at TEXT,
  solved_count INTEGER NOT NULL DEFAULT 0,
  elapsed_ms INTEGER,
  score INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS competition_room_questions (
  room_id BIGINT NOT NULL REFERENCES competition_rooms(id) ON DELETE CASCADE,
  question_id BIGINT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL,
  PRIMARY KEY (room_id,question_id)
);

CREATE TABLE IF NOT EXISTS competition_answers (
  room_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  question_id BIGINT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  answer TEXT NOT NULL,
  is_correct INTEGER NOT NULL CHECK (is_correct IN (0,1)),
  answered_at TEXT NOT NULL,
  PRIMARY KEY (room_id,user_id,question_id),
  FOREIGN KEY (room_id,user_id) REFERENCES competition_members(room_id,user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS competition_hint_usage (
  room_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  hint_id BIGINT NOT NULL REFERENCES hints(id) ON DELETE CASCADE,
  used_at TEXT NOT NULL,
  PRIMARY KEY (room_id,user_id,hint_id),
  FOREIGN KEY (room_id,user_id) REFERENCES competition_members(room_id,user_id) ON DELETE CASCADE
);

ALTER TABLE competition_rooms ADD COLUMN IF NOT EXISTS ended_at TEXT;
ALTER TABLE competition_rooms ADD COLUMN IF NOT EXISTS ended_by BIGINT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE competition_rooms ADD COLUMN IF NOT EXISTS end_reason TEXT;
ALTER TABLE competition_rooms ADD COLUMN IF NOT EXISTS room_name TEXT;
ALTER TABLE competition_rooms ADD COLUMN IF NOT EXISTS max_participants INTEGER;
ALTER TABLE competition_members ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE competition_members ADD COLUMN IF NOT EXISTS last_solved_at TEXT;
ALTER TABLE competition_members ADD COLUMN IF NOT EXISTS hints_used INTEGER NOT NULL DEFAULT 0;
ALTER TABLE competition_members ADD COLUMN IF NOT EXISTS is_bot INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_competition_rooms_code ON competition_rooms(code);
CREATE INDEX IF NOT EXISTS idx_competition_members_room ON competition_members(room_id);
CREATE INDEX IF NOT EXISTS idx_competition_bots_room ON competition_bots(room_id);
CREATE INDEX IF NOT EXISTS idx_competition_room_missions_order ON competition_room_missions(room_id,order_index);
