-- Allow public read access on avatars bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Allow public SELECT on avatar objects (so avatar URLs work for anyone)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polname = 'Avatar public read'
      AND polrelid = 'storage.objects'::regclass
  ) THEN
    CREATE POLICY "Avatar public read" ON storage.objects
      FOR SELECT
      USING (bucket_id = 'avatars');
  END IF;
END
$$;

-- Allow service role to insert/update/delete (our API uses admin client)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polname = 'Avatar service role write'
      AND polrelid = 'storage.objects'::regclass
  ) THEN
    CREATE POLICY "Avatar service role write" ON storage.objects
      FOR ALL
      USING (bucket_id = 'avatars');
  END IF;
END
$$;
