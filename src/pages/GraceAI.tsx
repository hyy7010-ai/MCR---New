import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { askGraceAIV2 } from '../services/geminiService';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from '../lib/supabase';
import { memberService } from '../services/memberService';
import { rosterService } from '../services/rosterService';

interface ChatMessage {
  q: string;
  a: string;
  action?: {
    label: string;
    path: string;
  };
}

const GraceAI: React.FC = () => {
  const { t, language } = useLanguage();
  const { church, profile } = useAuth();
  const navigate = useNavigate();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [links, setLinks] = useState<any[]>([]);
  const [roster, setRoster] = useState<any[]>([]);
  const [managers, setManagers] = useState<any[]>([]);

  useEffect(() => {
    const fetchData = async () => {
      if (!church?.id) return;
      
      const [m, l, r, mgrs] = await Promise.all([
        memberService.getMembers(church.id),
        memberService.getMemberLinks(church.id),
        rosterService.getAllRoster(church.id),
        supabase.from('profiles').select('full_name, role').eq('church_id', church.id).eq('role', 'Manager')
      ]);

      if (m) setMembers(m);
      if (l) setLinks(l);
      if (r) setRoster(r);
      if (mgrs.data) setManagers(mgrs.data);
    };
    fetchData();
  }, [church?.id]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || loading) return;

    const managerNames = managers.map(m => m.full_name).join(', ') || 'No managers data yet';
    
    // Create condensed context
    const membersData = members.map(m => ({
      name: m.name,
      status: m.status,
      friends: links.filter(l => l.source_id === m.id || l.target_id === m.id)
                    .map(l => {
                      const otherId = l.source_id === m.id ? l.target_id : l.source_id;
                      return members.find(mem => mem.id === otherId)?.name || 'Unknown';
                    })
    }));

    const rosterData = roster.map(r => ({
      date: r.date,
      person: r.profiles?.full_name || 'Assigned Member',
      role: r.role
    }));

    const dynamicContext = `System: GraceFlow. 
    Current Church: ${church?.name || 'Unknown'}. 
    Current User: ${profile?.full_name || 'Guest'} (${profile?.role || 'Unknown role'}). 
    Managers: ${managerNames}.
    Features: Roster, Members, Tasks, Giving, Prayer Wall.
    
    CHURCH DATA:
    Members & Relationships: ${JSON.stringify(membersData)}
    Service Schedule (Roster): ${JSON.stringify(rosterData)}`;

    setLoading(true);
    const result = await askGraceAIV2(
      question, 
      dynamicContext,
      language
    );
    
    setHistory(prev => [{ 
      q: question, 
      a: result.message, 
      action: result.action
    }, ...prev]);
    setLoading(false);
    setQuestion('');
  };

  return (
    <div className="flex flex-col h-full bg-surface">
      <div className="px-8 pt-10 pb-6 border-b border-outline-variant/10">
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-3xl bg-primary flex items-center justify-center text-white shadow-xl shadow-primary/20">
            <span className="material-symbols-outlined filled text-3xl">smart_toy</span>
          </div>
          <div>
            <h1 className="text-3xl font-serif font-black text-on-surface tracking-tight">Grace Assistant</h1>
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-outline opacity-60">AI Church Intelligence</p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col p-8 gap-8">
        <div className="flex-1 overflow-y-auto pr-4 space-y-6 no-scrollbar">
          <AnimatePresence mode="popLayout">
            {history.length === 0 && (
               <motion.div 
                 initial={{ opacity: 0, y: 20 }}
                 animate={{ opacity: 1, y: 0 }}
                 className="h-full flex flex-col items-center justify-center text-center opacity-40"
               >
                  <span className="material-symbols-outlined text-[80px] mb-4">auto_awesome</span>
                  <h2 className="text-xl font-serif font-bold mb-2">{t('howCanIHelp') || 'How can I help you today?'}</h2>
                  <p className="max-w-xs text-sm">{t('askAbout') || 'Ask about church personnel, service schedules, or theological insights.'}</p>
               </motion.div>
            )}
            
            {history.map((item, i) => (
              <motion.div 
                key={i} 
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                className="space-y-4"
              >
                <div className="flex justify-end">
                  <div className="bg-surface-container-high px-6 py-3 rounded-2xl rounded-tr-none max-w-[80%] border border-outline-variant/10">
                    <p className="text-sm font-medium text-on-surface">{item.q}</p>
                  </div>
                </div>
                <div className="flex gap-4">
                  <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                    <span className="material-symbols-outlined filled text-xl">smart_toy</span>
                  </div>
                  <div className="flex flex-col gap-3 max-w-[85%]">
                    <div className="bg-white px-6 py-4 rounded-3xl rounded-tl-none border border-primary/10 shadow-sm">
                      <p className="text-sm leading-relaxed text-on-surface-variant whitespace-pre-wrap">{item.a}</p>
                    </div>
                    
                    <div className="flex flex-wrap gap-2">
                      {item.action && (
                        <button 
                          onClick={() => navigate(item.action!.path)}
                          className="flex items-center gap-2 px-6 py-3 bg-on-surface text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all shadow-xl active:scale-95 group"
                        >
                          <span className="material-symbols-outlined text-sm group-hover:rotate-12 transition-transform">
                            {item.action.path.includes('roster') ? 'calendar_month' : 
                             item.action.path.includes('members') ? 'groups' : 
                             item.action.path.includes('tasks') ? 'assignment' : 'arrow_forward'}
                          </span>
                          {item.action.label}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          {loading && (
            <div className="flex gap-4 animate-pulse">
              <div className="h-10 w-10 rounded-xl bg-surface-container shrink-0"></div>
              <div className="h-20 w-1/2 bg-surface-container rounded-3xl"></div>
            </div>
          )}
        </div>

        <form onSubmit={handleAsk} className="relative">
          <div className="absolute -top-12 left-0 right-0 flex gap-2 overflow-x-auto no-scrollbar">
            {['checkRoster', 'memberStats', 'prayerList'].map(qKey => (
              <button 
                key={qKey}
                type="button"
                onClick={() => setQuestion(t(qKey))}
                className="whitespace-nowrap px-4 py-1.5 rounded-full bg-white border border-outline-variant/20 text-[10px] font-black uppercase tracking-widest text-outline hover:border-primary hover:text-primary transition-all shadow-sm"
              >
                {t(qKey)}
              </button>
            ))}
          </div>
          <input 
            type="text"
            className="w-full bg-white border-2 border-outline-variant/20 rounded-[32px] py-6 px-8 pr-20 text-md font-medium focus:border-primary focus:ring-8 focus:ring-primary/5 transition-all outline-none shadow-xl"
            placeholder={t('askGrace') || "Ask Grace Assistant..."}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <button 
            type="submit"
            disabled={loading || !question.trim()}
            className="absolute right-4 top-4 bottom-4 px-8 rounded-2xl bg-black text-white hover:bg-primary transition-all disabled:opacity-20 shadow-lg shadow-black/10 flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-2xl">arrow_upward</span>
          </button>
        </form>
      </div>
    </div>
  );
};

export default GraceAI;
