
import React, { useState, useEffect } from 'react';
import {
    Plus, Trash2, Edit3, FolderOpen, Globe, Lock, Users,
    MoreVertical, Loader2, Play, Settings, Share2, Copy,
    TrendingUp, BookOpen, ChevronRight, Search, Filter, Hash, Sparkles
} from 'lucide-react';
import { authClient } from '../src/authClient';

// Types
interface QuizCollection {
    id: string;
    owner_id: string;
    title: string;
    description?: string;
    cover_image?: string;
    color: string;
    icon: string;
    is_published: boolean;
    publish_status: string;
    fork_count: number;
    user_count: number;
    unitCount?: number;
    lessonCount?: number;
    challengeCount?: number;
    user_role?: string;
    created_at: number;
    updated_at: number;
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const getAuthHeader = () => {
    const token = authClient.getToken();
    return {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    };
};

// Color options for collections
const COLLECTION_COLORS = [
    { name: 'blue', bg: 'bg-blue-500', light: 'bg-blue-50', text: 'text-blue-600' },
    { name: 'green', bg: 'bg-green-500', light: 'bg-green-50', text: 'text-green-600' },
    { name: 'purple', bg: 'bg-purple-500', light: 'bg-purple-50', text: 'text-purple-600' },
    { name: 'orange', bg: 'bg-orange-500', light: 'bg-orange-50', text: 'text-orange-600' },
    { name: 'pink', bg: 'bg-pink-500', light: 'bg-pink-50', text: 'text-pink-600' },
    { name: 'indigo', bg: 'bg-indigo-500', light: 'bg-indigo-50', text: 'text-indigo-600' },
];

const COLLECTION_ICONS = ['📚', '🎯', '💡', '🧪', '📖', '🎓', '🔬', '💻', '🌟', '🏆', '🧠', '📝'];

interface CollectionsManagerProps {
    onSelectCollection: (collection: QuizCollection) => void;
    onEditCollection: (collection: QuizCollection) => void;
}

export default function CollectionsManager({ onSelectCollection, onEditCollection }: CollectionsManagerProps) {
    const [collections, setCollections] = useState<QuizCollection[]>([]);
    const [loading, setLoading] = useState(true);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [creating, setCreating] = useState(false);
    const [newCollection, setNewCollection] = useState({
        title: '',
        description: '',
        color: 'blue',
        icon: '📚'
    });
    const [showJoinModal, setShowJoinModal] = useState(false);
    const [inviteCode, setInviteCode] = useState('');
    const [joining, setJoining] = useState(false);

    const [menuOpen, setMenuOpen] = useState<string | null>(null);

    useEffect(() => {
        fetchCollections();

        // Handle invite code from URL
        const params = new URLSearchParams(window.location.search);
        const code = params.get('invite');
        if (code) {
            setInviteCode(code);
            setShowJoinModal(true);
            // Clear the URL parameter without refreshing
            const newUrl = window.location.pathname;
            window.history.replaceState({}, document.title, newUrl);
        }
    }, []);

    const fetchCollections = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_URL}/collections`, {
                headers: getAuthHeader()
            });
            const { data } = await res.json();
            setCollections(data || []);
        } catch (error) {
            console.error('Failed to fetch collections:', error);
        }
        setLoading(false);
    };

    const createCollection = async () => {
        if (!newCollection.title.trim()) return;
        setCreating(true);
        try {
            const res = await fetch(`${API_URL}/collections`, {
                method: 'POST',
                headers: getAuthHeader(),
                body: JSON.stringify(newCollection)
            });
            const { data } = await res.json();
            setCollections(prev => [data, ...prev]);
            setShowCreateModal(false);
            setNewCollection({ title: '', description: '', color: 'blue', icon: '📚' });
        } catch (error) {
            console.error('Failed to create collection:', error);
        }
        setCreating(false);
    };

    const handleJoinByCode = async () => {
        if (!inviteCode.trim()) return;
        setJoining(true);
        try {
            const res = await fetch(`${API_URL}/invitations/${inviteCode}/accept`, {
                method: 'POST',
                headers: getAuthHeader()
            });
            const result = await res.json();

            if (res.ok) {
                alert('已成功加入此题目集！');
                setInviteCode('');
                setShowJoinModal(false);
                fetchCollections();
            } else {
                alert(result.error || '加入失败，请检查邀请码是否正确或已过期');
            }
        } catch (error) {
            console.error('Failed to join:', error);
            alert('操作失败，请重试');
        }
        setJoining(false);
    };

    const handleInviteInputChange = (val: string) => {
        // If it looks like a URL or contains the invite parameter
        if (val.includes('invite=') || val.includes('http')) {
            try {
                // Try to extract code from URL
                const url = new URL(val.trim());
                const code = url.searchParams.get('invite');
                if (code) {
                    setInviteCode(code.toUpperCase().substring(0, 6));
                    return;
                }
            } catch (e) {
                // Not a valid URL, but maybe it contains the code
                const match = val.match(/[?&]invite=([A-Z0-9]{6})/i);
                if (match) {
                    setInviteCode(match[1].toUpperCase());
                    return;
                }
            }
        }

        // Default behavior: just take uppercase alphanumeric
        const clean = val.replace(/[^A-Z0-9]/gi, '').toUpperCase().substring(0, 6);
        setInviteCode(clean);
    };

    const deleteCollection = async (id: string) => {
        if (!confirm('确定要删除这个题目集吗？此操作不可恢复。')) return;
        try {
            await fetch(`${API_URL}/collections/${id}`, {
                method: 'DELETE',
                headers: getAuthHeader()
            });
            setCollections(prev => prev.filter(c => c.id !== id));
        } catch (error) {
            console.error('Failed to delete collection:', error);
        }
    };

    const togglePublish = async (collection: QuizCollection) => {
        const endpoint = collection.is_published ? 'unpublish' : 'publish';
        try {
            await fetch(`${API_URL}/collections/${collection.id}/${endpoint}`, {
                method: 'POST',
                headers: getAuthHeader()
            });
            setCollections(prev => prev.map(c =>
                c.id === collection.id
                    ? { ...c, is_published: !c.is_published, publish_status: c.is_published ? 'draft' : 'published' }
                    : c
            ));
        } catch (error) {
            console.error('Failed to toggle publish:', error);
        }
    };

    const leaveCollection = async (collectionId: string) => {
        if (!confirm('确定要退出这个题目集吗？你将无法再看到它，除非重新被邀请。')) return;
        try {
            const user = authClient.getUser();
            await fetch(`${API_URL}/collections/${collectionId}/members/${user?.id}`, {
                method: 'DELETE',
                headers: getAuthHeader()
            });
            setCollections(prev => prev.filter(c => c.id !== collectionId));
        } catch (error) {
            console.error('Failed to leave collection:', error);
        }
    };

    const getColorClasses = (colorName: string) => {
        return COLLECTION_COLORS.find(c => c.name === colorName) || COLLECTION_COLORS[0];
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Loader2 className="animate-spin text-blue-500" size={32} />
            </div>
        );
    }

    return (
        <div className="p-6 max-w-6xl mx-auto">
            {/* Header */}
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">我的题目集</h1>
                    <p className="text-gray-500 mt-1">管理你创建或加入的所有题目集</p>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={() => setShowJoinModal(true)}
                        className="bg-white border-2 border-gray-200 text-gray-700 px-4 py-2 rounded-xl font-bold flex items-center gap-2 hover:bg-gray-50 transition-colors"
                    >
                        <Hash size={20} className="text-pink-500" />
                        输入码加入
                    </button>
                    <button
                        onClick={() => setShowCreateModal(true)}
                        className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2 transition-colors"
                    >
                        <Plus size={20} />
                        创建题目集
                    </button>
                </div>
            </div>

            {/* Collections Grid */}
            {collections.length === 0 ? (
                <div className="text-center py-16 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
                    <FolderOpen className="mx-auto text-gray-300 mb-4" size={48} />
                    <h3 className="text-lg font-bold text-gray-700 mb-2">还没有题目集</h3>
                    <p className="text-gray-500 mb-4">创建你的第一个题目集，开始构建学习内容</p>
                    <button
                        onClick={() => setShowCreateModal(true)}
                        className="bg-blue-500 hover:bg-blue-600 text-white px-6 py-2 rounded-xl font-bold"
                    >
                        立即创建
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {collections.map(collection => {
                        const colorClasses = getColorClasses(collection.color);
                        const isOwner = collection.user_role === 'owner';

                        return (
                            <div
                                key={collection.id}
                                className="bg-white rounded-2xl border-2 border-gray-200 hover:border-gray-300 hover:shadow-lg transition-all overflow-hidden group"
                            >
                                {/* Header with color */}
                                <div className={`${colorClasses.bg} h-3`} />

                                <div className="p-5">
                                    {/* Title row */}
                                    <div className="flex items-start justify-between mb-3">
                                        <div className="flex items-center gap-3">
                                            <span className="text-3xl">{collection.icon}</span>
                                            <div>
                                                <h3 className="font-bold text-gray-800 line-clamp-1">{collection.title}</h3>
                                                <div className="flex items-center gap-2 mt-1">
                                                    {collection.is_published ? (
                                                        <span className="inline-flex items-center gap-1 text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
                                                            <Globe size={10} /> 已发布
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                                                            <Lock size={10} /> 私有
                                                        </span>
                                                    )}
                                                    {!isOwner && (
                                                        <span className="inline-flex items-center gap-1 text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                                                            <Users size={10} /> 已加入
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Menu */}
                                        <div className="relative">
                                            <button
                                                onClick={() => setMenuOpen(menuOpen === collection.id ? null : collection.id)}
                                                className="p-1 hover:bg-gray-100 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                                            >
                                                <MoreVertical size={18} className="text-gray-400" />
                                            </button>

                                            {menuOpen === collection.id && (
                                                <div className="absolute right-0 top-8 bg-white rounded-xl shadow-lg border border-gray-200 py-2 w-40 z-10">
                                                    {isOwner && (
                                                        <>
                                                            <button
                                                                onClick={() => { onEditCollection(collection); setMenuOpen(null); }}
                                                                className="w-full px-4 py-2 text-left hover:bg-gray-50 flex items-center gap-2 text-sm"
                                                            >
                                                                <Edit3 size={14} /> 编辑内容
                                                            </button>
                                                            <button
                                                                onClick={() => { togglePublish(collection); setMenuOpen(null); }}
                                                                className="w-full px-4 py-2 text-left hover:bg-gray-50 flex items-center gap-2 text-sm"
                                                            >
                                                                {collection.is_published ? <Lock size={14} /> : <Globe size={14} />}
                                                                {collection.is_published ? '取消发布' : '发布到市场'}
                                                            </button>
                                                            <hr className="my-2" />
                                                            <button
                                                                onClick={() => { deleteCollection(collection.id); setMenuOpen(null); }}
                                                                className="w-full px-4 py-2 text-left hover:bg-red-50 text-red-600 flex items-center gap-2 text-sm"
                                                            >
                                                                <Trash2 size={14} /> 删除
                                                            </button>
                                                        </>
                                                    )}
                                                    {!isOwner && (
                                                        <button
                                                            onClick={() => { leaveCollection(collection.id); setMenuOpen(null); }}
                                                            className="w-full px-4 py-2 text-left hover:bg-red-50 text-red-600 flex items-center gap-2 text-sm"
                                                        >
                                                            <Trash2 size={14} /> 退出题目集
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Description */}
                                    {collection.description && (
                                        <p className="text-gray-500 text-sm line-clamp-2 mb-4">{collection.description}</p>
                                    )}

                                    {/* Stats */}
                                    <div className="flex items-center gap-4 text-xs text-gray-400 mb-4">
                                        <span>{collection.unitCount || 0} 单元</span>
                                        <span>{collection.lessonCount || 0} 课程</span>
                                        <span>{collection.challengeCount || 0} 题目</span>
                                    </div>

                                    {/* Actions */}
                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => onSelectCollection(collection)}
                                            className={`flex-1 ${colorClasses.bg} text-white py-2 rounded-xl font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity`}
                                        >
                                            <Play size={16} /> 开始学习
                                        </button>
                                        {isOwner && (
                                            <button
                                                onClick={() => onEditCollection(collection)}
                                                className="px-4 py-2 border-2 border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
                                            >
                                                <Settings size={16} className="text-gray-500" />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Footer stats */}
                                {Boolean(collection.is_published) && (
                                    <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                                        <span className="flex items-center gap-1">
                                            <Users size={12} /> {collection.user_count} 用户
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <Copy size={12} /> {collection.fork_count} 次复制
                                        </span>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Create Modal */}
            {showCreateModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl w-full max-w-md p-6">
                        <h2 className="text-xl font-bold text-gray-800 mb-6">创建新题目集</h2>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-2">标题</label>
                                <input
                                    type="text"
                                    value={newCollection.title}
                                    onChange={e => setNewCollection(p => ({ ...p, title: e.target.value }))}
                                    placeholder="例如：生物化学期末复习"
                                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 outline-none"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-2">描述（可选）</label>
                                <textarea
                                    value={newCollection.description}
                                    onChange={e => setNewCollection(p => ({ ...p, description: e.target.value }))}
                                    placeholder="简单描述这个题目集的内容..."
                                    rows={3}
                                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 outline-none resize-none"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-2">图标</label>
                                <div className="flex flex-wrap gap-2">
                                    {COLLECTION_ICONS.map(icon => (
                                        <button
                                            key={icon}
                                            onClick={() => setNewCollection(p => ({ ...p, icon }))}
                                            className={`w-10 h-10 text-xl rounded-lg border-2 ${newCollection.icon === icon ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
                                                }`}
                                        >
                                            {icon}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-2">颜色</label>
                                <div className="flex gap-2">
                                    {COLLECTION_COLORS.map(color => (
                                        <button
                                            key={color.name}
                                            onClick={() => setNewCollection(p => ({ ...p, color: color.name }))}
                                            className={`w-8 h-8 rounded-full ${color.bg} ${newCollection.color === color.name ? 'ring-2 ring-offset-2 ring-gray-400' : ''
                                                }`}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-3 mt-8">
                            <button
                                onClick={() => setShowCreateModal(false)}
                                className="flex-1 py-3 border-2 border-gray-200 rounded-xl font-bold text-gray-600 hover:bg-gray-50"
                            >
                                取消
                            </button>
                            <button
                                onClick={createCollection}
                                disabled={!newCollection.title.trim() || creating}
                                className="flex-1 py-3 bg-blue-500 text-white rounded-xl font-bold hover:bg-blue-600 disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                {creating && <Loader2 size={16} className="animate-spin" />}
                                创建
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Join Modal */}
            {showJoinModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-300">
                        <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-8 text-center text-white relative">
                            <div className="w-16 h-16 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center mx-auto mb-4 border border-white/30">
                                <Hash className="text-white" size={32} />
                            </div>
                            <h2 className="text-2xl font-bold">加入新征程</h2>
                            <p className="text-indigo-100 mt-1 opacity-90">输入 6 位邀请码加入题目集</p>
                        </div>

                        <div className="p-8 space-y-8">
                            <div className="space-y-4">
                                <div className="bg-gray-50 p-6 rounded-2xl border-2 border-dashed border-gray-200 focus-within:border-indigo-500 focus-within:bg-white transition-all group">
                                    <input
                                        type="text"
                                        value={inviteCode}
                                        onChange={e => handleInviteInputChange(e.target.value)}
                                        placeholder="邀请码"
                                        className="w-full bg-transparent text-center text-4xl font-mono font-bold tracking-[0.5em] text-gray-800 outline-none placeholder:text-gray-200 uppercase"
                                        maxLength={100} // Increase to allow pasting URLs
                                        autoFocus
                                    />
                                </div>
                                <p className="text-center text-xs text-gray-400">或者点击分享给你的邀请链接直接加入</p>
                            </div>

                            <div className="flex gap-4">
                                <button
                                    onClick={() => setShowJoinModal(false)}
                                    className="flex-1 py-4 bg-gray-50 text-gray-500 rounded-2xl font-bold hover:bg-gray-100 transition-colors"
                                >
                                    取消
                                </button>
                                <button
                                    onClick={handleJoinByCode}
                                    disabled={inviteCode.length < 6 || joining}
                                    className="flex-[2] py-4 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100 disabled:opacity-50 flex items-center justify-center gap-2 group"
                                >
                                    {joining ? <Loader2 size={20} className="animate-spin" /> : (
                                        <>
                                            <span>立即加入</span>
                                            <ChevronRight size={20} className="group-hover:translate-x-1 transition-transform" />
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Click outside to close menu */}
            {menuOpen && (
                <div className="fixed inset-0 z-0" onClick={() => setMenuOpen(null)} />
            )}
        </div>
    );
}
