import { cookies } from 'next/headers';
import crypto from 'crypto';
import { supabaseAdmin } from './supabase';
import { Member } from '@/types/devotional';

const COOKIE_NAME = 'salmos_session_v1';
const SECRET = process.env.SESSION_SECRET || 'fallback-secret-key';

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const hashBuffer = crypto.scryptSync(pin, salt, 64);
  const keyBuffer = Buffer.from(key, 'hex');
  return crypto.timingSafeEqual(hashBuffer, keyBuffer);
}

function signMemberId(memberId: string): string {
  const sig = crypto.createHmac('sha256', SECRET).update(memberId).digest('hex');
  return `${memberId}.${sig}`;
}

function unsignMemberId(token: string): string | null {
  const [memberId, sig] = token.split('.');
  if (!memberId || !sig) return null;
  const expected = crypto.createHmac('sha256', SECRET).update(memberId).digest('hex');
  if (sig !== expected) return null;
  return memberId;
}

export async function setSessionCookie(memberId: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, signMemberId(memberId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 180, // Sesión persistente por 6 meses
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getCurrentMember(): Promise<Member | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(COOKIE_NAME)?.value;
  if (!raw) return null;

  const memberId = unsignMemberId(raw);
  if (!memberId) return null;

  const { data } = await supabaseAdmin
    .from('members')
    .select('id, name, avatar_color, pin_hash')
    .eq('id', memberId)
    .eq('is_active', true)
    .single();

  if (!data) return null;

  return {
    id: data.id,
    name: data.name,
    avatar_color: data.avatar_color,
    has_pin: Boolean(data.pin_hash),
  };
}