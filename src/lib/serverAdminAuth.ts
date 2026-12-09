import { NextResponse } from 'next/server';
import { dbAdmin, authAdmin } from '@/lib/firebase-admin';
import { isAdminEmail, isSuperAdminEmail } from '@/lib/adminAuth';

let staffCache: {
  adminEmails: Set<string>;
  superAdminEmails: Set<string>;
  expiresAt: number;
} | null = null;

async function getDynamicStaffSets() {
  const now = Date.now();
  if (staffCache && now < staffCache.expiresAt) {
    return staffCache;
  }

  const adminEmails = new Set<string>();
  const superAdminEmails = new Set<string>();

  if (dbAdmin) {
    try {
      const snap = await dbAdmin.collection('settings').doc('superAdminStaff').get();
      if (snap.exists && Array.isArray(snap.data()?.staff)) {
        snap.data().staff.forEach((s: any) => {
          if (s?.email && s?.status !== 'Suspended') {
            const email = s.email.toLowerCase().trim();
            adminEmails.add(email);
            if (s.role === 'Super Admin' && email !== 'admin@vegchennaisrilalitha.co.uk') {
              superAdminEmails.add(email);
            }
          }
        });
      }
    } catch {
      // ignore transient read errors
    }
  }

  staffCache = { adminEmails, superAdminEmails, expiresAt: now + 60_000 };
  return staffCache;
}

export function clearServerAdminStaffCache() {
  staffCache = null;
}

export async function isAuthorizedEmail(
  email?: string | null,
  requireSuperAdmin = false
): Promise<boolean> {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();

  if (requireSuperAdmin) {
    if (isSuperAdminEmail(normalized)) return true;
    const { superAdminEmails } = await getDynamicStaffSets();
    return superAdminEmails.has(normalized);
  }

  if (isAdminEmail(normalized) || isSuperAdminEmail(normalized)) return true;
  const { adminEmails } = await getDynamicStaffSets();
  return adminEmails.has(normalized);
}

export async function verifyAdminRequest(
  req: Request,
  requireSuperAdmin = false
): Promise<
  | { ok: true; email: string; decoded: any }
  | { ok: false; response: NextResponse }
> {
  if (!authAdmin) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Firebase Admin Auth not initialized on server' },
        { status: 503 }
      ),
    };
  }

  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Missing authentication token' }, { status: 401 }),
    };
  }

  let decoded: any;
  try {
    decoded = await authAdmin.verifyIdToken(token);
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Invalid or expired authentication token' },
        { status: 401 }
      ),
    };
  }

  const email = (decoded?.email || '').trim().toLowerCase();
  const authorized = await isAuthorizedEmail(email, requireSuperAdmin);
  if (!authorized) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Missing or insufficient permissions.' },
        { status: 403 }
      ),
    };
  }

  return { ok: true, email, decoded };
}
