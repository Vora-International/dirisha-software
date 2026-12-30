import 'server-only';

const need = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`Setting ${k} is missing`);
  return v;
};
export const env = {
  get url() {
    return need('SUPABASE_URL');
  },
  get key() {
    return need('SUPABASE_PUBLISHABLE_KEY');
  },
  get secret() {
    return need('SUPABASE_SECRET_KEY');
  },
  get app() {
    return (
      process.env.APP_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : 'http://localhost:3000')
    );
  },
};
