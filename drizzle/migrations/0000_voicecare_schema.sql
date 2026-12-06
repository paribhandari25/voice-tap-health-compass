CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile select" ON public.profiles FOR SELECT TO authenticated USING ((select auth.uid()) = id);
CREATE POLICY "own profile insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = id);
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE TO authenticated USING ((select auth.uid()) = id) WITH CHECK ((select auth.uid()) = id);

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name) VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email,'@',1)));
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TABLE public.voice_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  pitch_hz real,
  pitch_variability real,
  speaking_pace real,
  pause_pct real,
  loudness_db real,
  duration_sec real
);
CREATE INDEX voice_sessions_user_idx ON public.voice_sessions (user_id, recorded_at desc);
GRANT SELECT, INSERT, DELETE ON public.voice_sessions TO authenticated;
GRANT ALL ON public.voice_sessions TO service_role;
ALTER TABLE public.voice_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own voice select" ON public.voice_sessions FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "own voice insert" ON public.voice_sessions FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "own voice delete" ON public.voice_sessions FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.tap_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  tap_count int NOT NULL,
  rhythm_consistency real,
  mean_interval_ms real,
  accuracy_pct real
);
CREATE INDEX tap_sessions_user_idx ON public.tap_sessions (user_id, recorded_at desc);
GRANT SELECT, INSERT, DELETE ON public.tap_sessions TO authenticated;
GRANT ALL ON public.tap_sessions TO service_role;
ALTER TABLE public.tap_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own tap select" ON public.tap_sessions FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "own tap insert" ON public.tap_sessions FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "own tap delete" ON public.tap_sessions FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.progression_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  computed_at timestamptz NOT NULL DEFAULT now(),
  score real NOT NULL,
  contributions jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX progression_scores_user_idx ON public.progression_scores (user_id, computed_at desc);
GRANT ALL ON public.progression_scores TO service_role;
ALTER TABLE public.progression_scores ENABLE ROW LEVEL SECURITY;