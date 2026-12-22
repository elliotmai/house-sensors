// Mock stand-in for src/config/hive.js (mock harness only). No sign-in, no network.
export const SUPABASE_URL = 'about:blank';
export const SUPABASE_PUBLISHABLE_KEY = 'mock';
export const HIVE_SIGN_IN_URL = 'https://hive.example.invalid';
export const supabase = null;
export const pool = null;
export const poolHousehold = async () => 'mock-household';
export const ownerSignIn = async () => 'owner';
