import { supabase } from '../lib/supabase';

export interface Assignment {
  id: string;
  staffId: string;
  role: string;
  color?: string;
}

export interface RosterRecord {
  id: string;
  church_id: string;
  date: string; // YYYY-MM-DD
  staff_id: string;
  role: string;
  color?: string;
  created_at: string;
}

export const rosterService = {
  async getRosterByMonth(churchId: string, monthStr: string) {
    // monthStr: YYYY-MM
    const { data, error } = await supabase
      .from('rosters')
      .select('*')
      .eq('church_id', churchId)
      .like('date', `${monthStr}%`);
    
    if (error) {
       // Table might not exist yet, return empty
       console.warn('Roster fetch error:', error);
       return [];
    }
    return data as RosterRecord[];
  },

  async saveAssignments(churchId: string, date: string, assignments: Omit<Assignment, 'id'>[]) {
    // Delete existing for that day first
    await supabase
      .from('rosters')
      .delete()
      .eq('church_id', churchId)
      .eq('date', date);

    if (assignments.length === 0) return;

    const toInsert = assignments.map(a => ({
      church_id: churchId,
      date,
      staff_id: a.staffId,
      role: a.role,
      color: a.color
    }));

    const { error } = await supabase
      .from('rosters')
      .insert(toInsert);

    if (error) throw error;
  },

  async getAllRoster(churchId: string) {
    const { data, error } = await supabase
      .from('rosters')
      .select('*, profiles:staff_id(full_name)')
      .eq('church_id', churchId)
      .order('date', { ascending: true });
    
    if (error) return [];
    return data;
  },

  async getUnavailabilities(churchId: string, monthStr: string) {
    const { data, error } = await supabase
      .from('unavailabilities')
      .select('*')
      .eq('church_id', churchId)
      .like('date', `${monthStr}%`);
    
    if (error) return [];
    return data;
  },

  async toggleUnavailability(churchId: string, userId: string, date: string, isUnavailable: boolean) {
    if (isUnavailable) {
      const { error } = await supabase
        .from('unavailabilities')
        .insert({ church_id: churchId, user_id: userId, date });
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('unavailabilities')
        .delete()
        .eq('church_id', churchId)
        .eq('user_id', userId)
        .eq('date', date);
      if (error) throw error;
    }
  }
};
