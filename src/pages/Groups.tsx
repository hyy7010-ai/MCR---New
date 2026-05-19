import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useLanguage } from '../contexts/LanguageContext';
import { useMode } from '../contexts/ModeContext';
import { useAuth } from '../contexts/AuthContext';
import { getActiveChurchId } from '../lib/permissions';
import { logActivity } from '../services/activityService';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Group {
  id: string;
  name: string;
  description: string;
  color: string;
  createdAt: string;
}

interface Post {
  id: string;
  groupId: string;
  type: 'text' | 'link' | 'photo';
  content: string;
  url?: string;
  imageUrl?: string;
  authorName: string;
  createdAt: string;
}

const GROUP_COLORS = [
  '#2563EB', '#7C3AED', '#059669', '#DC2626',
  '#D97706', '#0891B2', '#DB2777', '#374151',
];

const DEFAULT_GROUPS: Group[] = [];

export default function Groups() {
  const { isZh } = useLanguage();
  const { mode } = useMode();
  const { profile, church } = useAuth();
  const activeChurchId = getActiveChurchId(profile, church);
  const churchKey = (base: string) => `${base}_${activeChurchId || 'demo'}`;

  const isManager = mode === 'Manager';

  // ── State ──────────────────────────────────────────────────────────────────
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);

  // Group management
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [editingGroup, setEditingGroup] = useState<Group | null>(null);
  const [groupDraft, setGroupDraft] = useState({ name: '', description: '', color: GROUP_COLORS[0] });

  // Post creation
  const [isPosting, setIsPosting] = useState(false);
  const [postDraft, setPostDraft] = useState({ type: 'text' as 'text' | 'link' | 'photo', content: '', url: '', imageUrl: '' });
  const fileRef = useRef<HTMLInputElement>(null);

  // ── Load groups ───────────────────────────────────────────────────────────
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(churchKey('church_groups')) || '[]');
      setGroups(saved.length > 0 ? saved : DEFAULT_GROUPS);
    } catch { setGroups(DEFAULT_GROUPS); }
  }, [activeChurchId]);

  // ── Load posts for selected group ─────────────────────────────────────────
  useEffect(() => {
    if (!selectedGroup) { setPosts([]); return; }
    try {
      const saved = JSON.parse(localStorage.getItem(churchKey(`group_posts_${selectedGroup.id}`)) || '[]');
      setPosts(saved);
    } catch { setPosts([]); }
  }, [selectedGroup?.id, activeChurchId]);

  const saveGroups = (g: Group[]) => {
    setGroups(g);
    localStorage.setItem(churchKey('church_groups'), JSON.stringify(g));
  };

  const savePosts = (groupId: string, p: Post[]) => {
    setPosts(p);
    localStorage.setItem(churchKey(`group_posts_${groupId}`), JSON.stringify(p));
  };

  // ── Group CRUD ────────────────────────────────────────────────────────────
  const _log = (action: string, target: string, note?: string) => {
    const cid = activeChurchId;
    if (!cid) return;
    logActivity({ churchId: cid, userId: profile?.id, userName: profile?.full_name || 'Admin', userRole: profile?.role || 'Manager', action, target, type: 'System', note });
  };

  const handleCreateGroup = () => {
    if (!groupDraft.name.trim()) return;
    const newGroup: Group = {
      id: `g_${Date.now()}`,
      name: groupDraft.name.trim(),
      description: groupDraft.description.trim(),
      color: groupDraft.color,
      createdAt: new Date().toISOString(),
    };
    saveGroups([...groups, newGroup]);
    setGroupDraft({ name: '', description: '', color: GROUP_COLORS[0] });
    setIsCreatingGroup(false);
    _log('Created group', groupDraft.name.trim());
  };

  const handleUpdateGroup = () => {
    if (!editingGroup || !groupDraft.name.trim()) return;
    const updated = groups.map(g => g.id === editingGroup.id ? { ...g, name: groupDraft.name, description: groupDraft.description, color: groupDraft.color } : g);
    saveGroups(updated);
    if (selectedGroup?.id === editingGroup.id) setSelectedGroup({ ...editingGroup, name: groupDraft.name, description: groupDraft.description, color: groupDraft.color });
    const note = editingGroup.name !== groupDraft.name ? `Name: "${editingGroup.name}" → "${groupDraft.name}"` : 'Details updated';
    _log('Updated group', groupDraft.name.trim(), note);
    setEditingGroup(null);
    setGroupDraft({ name: '', description: '', color: GROUP_COLORS[0] });
  };

  const handleDeleteGroup = (id: string) => {
    if (!window.confirm(isZh ? '确定删除这个小组？' : 'Delete this group?')) return;
    const target = groups.find(g => g.id === id)?.name || id;
    saveGroups(groups.filter(g => g.id !== id));
    localStorage.removeItem(churchKey(`group_posts_${id}`));
    if (selectedGroup?.id === id) setSelectedGroup(null);
    _log('Deleted group', target);
  };

  const openEditGroup = (g: Group) => {
    setEditingGroup(g);
    setGroupDraft({ name: g.name, description: g.description, color: g.color });
  };

  // ── Post CRUD ─────────────────────────────────────────────────────────────
  const handlePost = () => {
    if (!selectedGroup) return;
    if (postDraft.type === 'text' && !postDraft.content.trim()) return;
    if (postDraft.type === 'link' && !postDraft.url.trim()) return;
    if (postDraft.type === 'photo' && !postDraft.imageUrl) return;

    const newPost: Post = {
      id: `p_${Date.now()}`,
      groupId: selectedGroup.id,
      type: postDraft.type,
      content: postDraft.content.trim(),
      url: postDraft.url.trim() || undefined,
      imageUrl: postDraft.imageUrl || undefined,
      authorName: profile?.full_name || (isZh ? '匿名' : 'Anonymous'),
      createdAt: new Date().toISOString(),
    };

    const updated = [newPost, ...posts];
    savePosts(selectedGroup.id, updated);
    setPostDraft({ type: 'text', content: '', url: '', imageUrl: '' });
    setIsPosting(false);
    _log('Posted in group', selectedGroup.name, postDraft.content.slice(0, 80) || postDraft.url || 'Photo');
  };

  const handleDeletePost = (postId: string) => {
    if (!selectedGroup) return;
    const updated = posts.filter(p => p.id !== postId);
    savePosts(selectedGroup.id, updated);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => setPostDraft(prev => ({ ...prev, imageUrl: ev.target?.result as string, type: 'photo' }));
    reader.readAsDataURL(file);
  };

  const formatDate = (iso: string) => {
    try { return new Date(iso).toLocaleDateString(isZh ? 'zh-CN' : 'en-AU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch { return iso; }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex h-full bg-[#F7F6F3] overflow-hidden">

      {/* ── Left sidebar: group list ── */}
      <div className="w-72 flex-shrink-0 bg-white border-r border-outline-variant/10 flex flex-col shadow-sm">
        <div className="p-6 border-b border-outline-variant/10">
          <h2 className="font-serif text-2xl font-black text-on-surface">{isZh ? '小组' : 'Groups'}</h2>
          <p className="text-[10px] font-black uppercase tracking-widest text-outline mt-0.5">
            {isManager ? (isZh ? '管理员 · 全部小组' : 'Manager · All Groups') : (isZh ? '成员模式' : 'Member View')}
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {groups.length === 0 && !isManager && (
            <div className="py-16 text-center px-4">
              <span className="material-symbols-outlined text-5xl text-outline/20 mb-3 block">group</span>
              <p className="text-sm text-outline/50 font-medium">{isZh ? '暂无小组' : 'No groups yet'}</p>
            </div>
          )}

          {groups.map(g => (
            <div
              key={g.id}
              onClick={() => setSelectedGroup(g)}
              className={`group relative w-full rounded-2xl p-4 cursor-pointer transition-all flex items-center gap-3 ${
                selectedGroup?.id === g.id
                  ? 'text-white shadow-lg'
                  : 'hover:bg-surface-container-low text-on-surface'
              }`}
              style={selectedGroup?.id === g.id ? { background: g.color } : {}}
            >
              {/* Color dot */}
              <div className="w-10 h-10 rounded-xl flex-shrink-0 flex items-center justify-center text-white font-black text-lg"
                style={{ background: selectedGroup?.id === g.id ? 'rgba(255,255,255,0.2)' : g.color }}>
                {g.name.charAt(0)}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm truncate">{g.name}</p>
                {g.description && <p className={`text-[10px] truncate mt-0.5 ${selectedGroup?.id === g.id ? 'text-white/70' : 'text-outline'}`}>{g.description}</p>}
              </div>

              {/* Manager edit/delete */}
              {isManager && (
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={e => { e.stopPropagation(); openEditGroup(g); }}
                    className="w-7 h-7 rounded-lg bg-white/20 hover:bg-white/40 flex items-center justify-center transition-colors"
                  >
                    <span className="material-symbols-outlined text-[13px]">edit</span>
                  </button>
                  <button
                    onClick={e => { e.stopPropagation(); handleDeleteGroup(g.id); }}
                    className="w-7 h-7 rounded-lg bg-error/10 hover:bg-error text-error hover:text-white flex items-center justify-center transition-all"
                  >
                    <span className="material-symbols-outlined text-[13px]">delete</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Manager: create group button */}
        {isManager && (
          <div className="p-4 border-t border-outline-variant/10">
            <button
              onClick={() => { setIsCreatingGroup(true); setEditingGroup(null); setGroupDraft({ name: '', description: '', color: GROUP_COLORS[0] }); }}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed border-primary/30 text-primary hover:bg-primary hover:text-white hover:border-primary transition-all font-black text-[11px] uppercase tracking-widest"
            >
              <span className="material-symbols-outlined text-sm">add</span>
              {isZh ? '新建小组' : 'New Group'}
            </button>
          </div>
        )}
      </div>

      {/* ── Main content area ── */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">

        {/* No group selected */}
        {!selectedGroup ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-6 text-center p-12">
            <div className="w-24 h-24 rounded-[32px] bg-surface-container flex items-center justify-center">
              <span className="material-symbols-outlined text-5xl text-outline/30">group</span>
            </div>
            <div>
              <h3 className="font-serif text-2xl font-black text-on-surface/40">
                {isZh ? (groups.length === 0 && isManager ? '先创建小组' : '选择一个小组') : (groups.length === 0 && isManager ? 'Create a group first' : 'Select a group')}
              </h3>
              <p className="text-sm text-outline mt-2">
                {isManager
                  ? (isZh ? '点击左侧"新建小组"开始。管理员可查看所有小组。' : 'Click "New Group" on the left to start.')
                  : (isZh ? '从左侧选择你的小组查看分享内容' : 'Select your group from the left')}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Group header */}
            <div className="flex items-center justify-between px-8 py-5 bg-white border-b border-outline-variant/10 shadow-sm">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-white font-black text-lg"
                  style={{ background: selectedGroup.color }}>
                  {selectedGroup.name.charAt(0)}
                </div>
                <div>
                  <h2 className="font-serif text-xl font-black text-on-surface">{selectedGroup.name}</h2>
                  {selectedGroup.description && <p className="text-xs text-outline">{selectedGroup.description}</p>}
                </div>
              </div>
              <button
                onClick={() => setIsPosting(true)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-2xl text-white font-black text-[11px] uppercase tracking-widest shadow-lg transition-all hover:opacity-90 active:scale-95"
                style={{ background: selectedGroup.color }}
              >
                <span className="material-symbols-outlined text-sm">add_circle</span>
                {isZh ? '分享内容' : 'Share'}
              </button>
            </div>

            {/* Post creation form */}
            <AnimatePresence>
              {isPosting && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden bg-white border-b border-outline-variant/10"
                >
                  <div className="px-8 py-6 space-y-4">
                    {/* Type selector */}
                    <div className="flex gap-2">
                      {([
                        { type: 'text', icon: 'notes', label: isZh ? '文字' : 'Text' },
                        { type: 'link', icon: 'link', label: isZh ? '链接' : 'Link' },
                        { type: 'photo', icon: 'image', label: isZh ? '照片' : 'Photo' },
                      ] as const).map(opt => (
                        <button
                          key={opt.type}
                          onClick={() => setPostDraft(p => ({ ...p, type: opt.type }))}
                          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                            postDraft.type === opt.type ? 'text-white' : 'bg-surface-container text-outline hover:bg-surface-container-high'
                          }`}
                          style={postDraft.type === opt.type ? { background: selectedGroup.color } : {}}
                        >
                          <span className="material-symbols-outlined text-sm">{opt.icon}</span>
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {postDraft.type === 'text' && (
                      <textarea
                        value={postDraft.content}
                        onChange={e => setPostDraft(p => ({ ...p, content: e.target.value }))}
                        placeholder={isZh ? '写点什么分享给小组...' : 'Share something with the group...'}
                        className="w-full bg-surface-container-low rounded-2xl p-4 text-sm resize-none outline-none focus:ring-2 transition-all h-28"
                        style={{ '--tw-ring-color': selectedGroup.color } as any}
                      />
                    )}

                    {postDraft.type === 'link' && (
                      <div className="space-y-3">
                        <input
                          type="url"
                          value={postDraft.url}
                          onChange={e => setPostDraft(p => ({ ...p, url: e.target.value }))}
                          placeholder="https://..."
                          className="w-full bg-surface-container-low rounded-2xl px-5 py-3 text-sm outline-none focus:ring-2 transition-all"
                        />
                        <input
                          value={postDraft.content}
                          onChange={e => setPostDraft(p => ({ ...p, content: e.target.value }))}
                          placeholder={isZh ? '链接描述（可选）' : 'Description (optional)'}
                          className="w-full bg-surface-container-low rounded-2xl px-5 py-3 text-sm outline-none"
                        />
                      </div>
                    )}

                    {postDraft.type === 'photo' && (
                      <div className="space-y-3">
                        <input type="file" ref={fileRef} accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                        {postDraft.imageUrl ? (
                          <div className="relative">
                            <img src={postDraft.imageUrl} alt="preview" className="max-h-48 rounded-2xl object-cover w-full" />
                            <button onClick={() => setPostDraft(p => ({ ...p, imageUrl: '' }))} className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center">
                              <span className="material-symbols-outlined text-sm">close</span>
                            </button>
                          </div>
                        ) : (
                          <button onClick={() => fileRef.current?.click()} className="w-full h-32 rounded-2xl border-2 border-dashed border-outline-variant/40 flex flex-col items-center justify-center gap-2 text-outline hover:border-primary hover:text-primary transition-all">
                            <span className="material-symbols-outlined text-3xl">add_photo_alternate</span>
                            <span className="text-xs font-bold">{isZh ? '选择照片' : 'Choose Photo'}</span>
                          </button>
                        )}
                        <input
                          value={postDraft.content}
                          onChange={e => setPostDraft(p => ({ ...p, content: e.target.value }))}
                          placeholder={isZh ? '添加说明（可选）' : 'Caption (optional)'}
                          className="w-full bg-surface-container-low rounded-2xl px-5 py-3 text-sm outline-none"
                        />
                      </div>
                    )}

                    <div className="flex gap-3">
                      <button
                        onClick={handlePost}
                        className="px-8 py-3 rounded-2xl text-white font-black text-sm uppercase tracking-widest hover:opacity-90 transition-all shadow-lg"
                        style={{ background: selectedGroup.color }}
                      >
                        {isZh ? '发布' : 'Post'}
                      </button>
                      <button
                        onClick={() => { setIsPosting(false); setPostDraft({ type: 'text', content: '', url: '', imageUrl: '' }); }}
                        className="px-6 py-3 rounded-2xl bg-surface-container text-outline font-black text-sm hover:bg-error/10 hover:text-error transition-all"
                      >
                        {isZh ? '取消' : 'Cancel'}
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Posts feed */}
            <div className="flex-1 overflow-y-auto p-8 space-y-4">
              {posts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-24 text-center">
                  <span className="material-symbols-outlined text-6xl text-outline/20 mb-4">forum</span>
                  <p className="font-bold text-outline/40 text-lg">{isZh ? '还没有分享内容' : 'No posts yet'}</p>
                  <p className="text-outline/30 text-sm mt-1">{isZh ? '点击右上角"分享内容"开始' : 'Click "Share" above to get started'}</p>
                </div>
              ) : (
                posts.map(post => (
                  <motion.div
                    key={post.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white rounded-[24px] p-6 shadow-sm border border-outline-variant/10 group relative"
                  >
                    {/* Author + date */}
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-black text-sm"
                          style={{ background: selectedGroup.color }}>
                          {post.authorName.charAt(0)}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-on-surface">{post.authorName}</p>
                          <p className="text-[10px] text-outline">{formatDate(post.createdAt)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-full ${
                          post.type === 'link' ? 'bg-blue-50 text-blue-600'
                          : post.type === 'photo' ? 'bg-purple-50 text-purple-600'
                          : 'bg-surface-container text-outline'
                        }`}>
                          {post.type === 'link' ? '🔗 ' : post.type === 'photo' ? '📷 ' : '💬 '}{post.type.toUpperCase()}
                        </span>
                        {isManager && (
                          <button onClick={() => handleDeletePost(post.id)} className="w-8 h-8 rounded-xl bg-error/0 hover:bg-error/10 text-outline/0 hover:text-error flex items-center justify-center transition-all opacity-0 group-hover:opacity-100">
                            <span className="material-symbols-outlined text-sm">delete</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Content */}
                    {post.type === 'text' && (
                      <p className="text-sm text-on-surface leading-relaxed whitespace-pre-wrap">{post.content}</p>
                    )}

                    {post.type === 'link' && (
                      <div className="space-y-3">
                        {post.content && <p className="text-sm text-on-surface-variant">{post.content}</p>}
                        <a
                          href={post.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-3 p-4 rounded-2xl border border-outline-variant/20 hover:border-primary/40 hover:bg-primary/5 transition-all group/link"
                        >
                          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 flex-shrink-0">
                            <span className="material-symbols-outlined">open_in_new</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-primary truncate group-hover/link:underline">{post.url}</p>
                            <p className="text-[10px] text-outline">{isZh ? '点击一键打开' : 'Click to open'}</p>
                          </div>
                          <span className="material-symbols-outlined text-primary/40 text-xl">arrow_forward</span>
                        </a>
                      </div>
                    )}

                    {post.type === 'photo' && (
                      <div className="space-y-3">
                        {post.imageUrl && (
                          <img src={post.imageUrl} alt={post.content || 'photo'} className="w-full max-h-80 rounded-2xl object-cover" />
                        )}
                        {post.content && <p className="text-sm text-on-surface-variant">{post.content}</p>}
                      </div>
                    )}
                  </motion.div>
                ))
              )}
            </div>
          </>
        )}
      </div>

      {/* ── Create / Edit Group Modal ── */}
      <AnimatePresence>
        {(isCreatingGroup || editingGroup) && isManager && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => { setIsCreatingGroup(false); setEditingGroup(null); }}
              className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
            <motion.div initial={{ scale: 0.9, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative bg-white rounded-[40px] w-full max-w-md p-8 shadow-2xl space-y-6"
            >
              <div>
                <h3 className="font-serif text-2xl font-black">{editingGroup ? (isZh ? '编辑小组' : 'Edit Group') : (isZh ? '新建小组' : 'New Group')}</h3>
                <p className="text-xs text-outline mt-1">{isZh ? '设置小组名称和颜色' : 'Set group name and colour'}</p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-outline ml-1">{isZh ? '小组名称 *' : 'Group Name *'}</label>
                  <input
                    autoFocus
                    value={groupDraft.name}
                    onChange={e => setGroupDraft(p => ({ ...p, name: e.target.value }))}
                    placeholder={isZh ? '例如：青年小组' : 'e.g. Youth Group'}
                    className="w-full h-12 rounded-2xl bg-surface-container-low border border-outline-variant/30 px-5 font-bold outline-none focus:border-primary transition-all"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-outline ml-1">{isZh ? '简介（可选）' : 'Description (optional)'}</label>
                  <input
                    value={groupDraft.description}
                    onChange={e => setGroupDraft(p => ({ ...p, description: e.target.value }))}
                    placeholder={isZh ? '小组简介' : 'Brief description'}
                    className="w-full h-12 rounded-2xl bg-surface-container-low border border-outline-variant/30 px-5 outline-none focus:border-primary transition-all text-sm"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-outline ml-1">{isZh ? '颜色' : 'Color'}</label>
                  <div className="flex gap-2 flex-wrap">
                    {GROUP_COLORS.map(c => (
                      <button key={c} onClick={() => setGroupDraft(p => ({ ...p, color: c }))}
                        className="w-10 h-10 rounded-xl transition-all hover:scale-110 active:scale-95 relative"
                        style={{ background: c, outline: groupDraft.color === c ? `3px solid ${c}` : 'none', outlineOffset: '3px' }}>
                        {groupDraft.color === c && <span className="absolute inset-0 flex items-center justify-center text-white text-[13px]">✓</span>}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={editingGroup ? handleUpdateGroup : handleCreateGroup}
                  disabled={!groupDraft.name.trim()}
                  className="flex-1 py-4 rounded-2xl text-white font-black uppercase tracking-widest shadow-lg hover:opacity-90 transition-all disabled:opacity-30"
                  style={{ background: groupDraft.color }}
                >
                  {editingGroup ? (isZh ? '保存修改' : 'Save') : (isZh ? '创建小组' : 'Create Group')}
                </button>
                <button onClick={() => { setIsCreatingGroup(false); setEditingGroup(null); }}
                  className="px-6 py-4 rounded-2xl bg-surface-container text-outline font-black hover:bg-error/10 hover:text-error transition-all">
                  {isZh ? '取消' : 'Cancel'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
