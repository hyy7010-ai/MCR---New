import { supabase } from '../lib/supabase';

export interface ActivityEntry {
  id: string;
  church_id: string;
  user_id: string | null;
  user_name: string;
  user_role: string;
  action: string;
  target: string;
  type: 'Resource' | 'Roster' | 'Member' | 'System';
  note?: string | null;
  created_at: string;
}

const LOCAL_KEY = (churchId: string) => `activity_log_${churchId}`;
const MAX_LOCAL = 200;

function getLocalActivities(churchId: string): ActivityEntry[] {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY(churchId)) || '[]');
  } catch {
    return [];
  }
}

function saveLocalActivity(entry: ActivityEntry) {
  try {
    const existing = getLocalActivities(entry.church_id);
    const updated = [entry, ...existing].slice(0, MAX_LOCAL);
    localStorage.setItem(LOCAL_KEY(entry.church_id), JSON.stringify(updated));
  } catch {
    // localStorage full — silently ignore
  }
}

export async function logActivity(params: {
  churchId: string;
  userId?: string;
  userName: string;
  userRole: string;
  action: string;
  target: string;
  type: 'Resource' | 'Roster' | 'Member' | 'System';
  note?: string;
}) {
  const entry: ActivityEntry = {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    church_id: params.churchId,
    user_id: params.userId || null,
    user_name: params.userName,
    user_role: params.userRole,
    action: params.action,
    target: params.target,
    type: params.type,
    note: params.note || null,
    created_at: new Date().toISOString(),
  };

  // Always save locally first (instant, no network)
  saveLocalActivity(entry);

  // Then try to persist to Supabase (silently fails in demo mode)
  try {
    await supabase.from('activity_logs').insert({
      church_id: entry.church_id,
      user_id: entry.user_id,
      user_name: entry.user_name,
      user_role: entry.user_role,
      action: entry.action,
      target: entry.target,
      type: entry.type,
      note: entry.note,
    });
  } catch {
    // Demo mode or table missing — localStorage already has it
  }
}

export async function fetchActivities(churchId: string, limit = 100): Promise<ActivityEntry[]> {
  try {
    const { data, error } = await supabase
      .from('activity_logs')
      .select('*')
      .eq('church_id', churchId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;

    // Merge Supabase results with local (deduplicate by id)
    const supabaseData = (data || []) as ActivityEntry[];
    const local = getLocalActivities(churchId).filter(
      l => !supabaseData.some(s => s.id === l.id)
    );
    return [...supabaseData, ...local]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, limit);
  } catch {
    // Fallback to local only
    return getLocalActivities(churchId).slice(0, limit);
  }
}
