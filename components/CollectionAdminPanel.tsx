
import React, { useState, useEffect } from 'react';
import {
    Zap, Briefcase, Library, Sparkles, Settings as SettingsIcon,
    Users, UserPlus, Crown, User, Trash2, Loader2, Plus, ChevronDown, ChevronRight,
    BookOpen, ArrowLeft, Mail, Copy, Check, Table2
} from 'lucide-react';
import CollectionTableView from './CollectionTableView';
import { authClient } from '../src/authClient';
import AdminGenerator from './AdminGenerator';
import AdminLibrary from './AdminLibrary';
import PersonalAISettings from './PersonalAISettingsV2';
import { Unit, KnowledgeItem } from '../types';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const getAuthHeader = () => {
    const token = authClient.getToken();
    return {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    };
};

// Types
interface CollectionUnit {
    id: string;
    title: string;
    description?: string;
    color: string;
    order_index: number;
    lessons: CollectionLesson[];
}

interface CollectionLesson {
    id: string;
    title: string;
    order_index: number;
    challengeCount?: number;
}

interface CollectionMember {
    user_id: string;
    user_email: string;
    role: 'owner' | 'collaborator' | 'user';
    joined_at: number;
}

interface CollectionAdminPanelProps {
    collectionId: string;
    onBack: () => void;
}

const COLORS = [
    { name: 'blue', bg: 'bg-blue-500' },
    { name: 'green', bg: 'bg-green-500' },
    { name: 'purple', bg: 'bg-purple-500' },
    { name: 'orange', bg: 'bg-orange-500' },
    { name: 'pink', bg: 'bg-pink-500' },
    { name: 'indigo', bg: 'bg-indigo-500' },
];

export default function CollectionAdminPanel({ collectionId, onBack }: CollectionAdminPanelProps) {
    const [collection, setCollection] = useState<any>(null);
    const [units, setUnits] = useState<CollectionUnit[]>([]);
    const [members, setMembers] = useState<CollectionMember[]>([]);
    const [loading, setLoading] = useState(true);
    const [userRole, setUserRole] = useState<'owner' | 'collaborator' | 'user' | null>(null);

    // Admin mode tabs
    const [adminMode, setAdminMode] = useState<'content' | 'generate' | 'library' | 'ai_settings' | 'members' | 'settings' | 'table'>('content');

    // Knowledge base for AI generation
    const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeItem[]>([]);

    // Content editing states
    const [expandedUnit, setExpandedUnit] = useState<string | null>(null);
    const [expandedLesson, setExpandedLesson] = useState<string | null>(null);
    const [lessonChallenges, setLessonChallenges] = useState<Record<string, any[]>>({});

    // Modal states
    const [showAddUnit, setShowAddUnit] = useState(false);
    const [newUnitTitle, setNewUnitTitle] = useState('');
    const [newUnitColor, setNewUnitColor] = useState('blue');
    const [addingLessonToUnit, setAddingLessonToUnit] = useState<string | null>(null);
    const [newLessonTitle, setNewLessonTitle] = useState('');
    const [addingChallengeToLesson, setAddingChallengeToLesson] = useState<string | null>(null);
    const [newChallenge, setNewChallenge] = useState({
        type: 'SINGLE_CHOICE',
        question: '',
        correct_answer: '',
        options: ['', '', '', ''],
        explanation: ''
    });

    // Invite modal
    const [showInviteModal, setShowInviteModal] = useState(false);
    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteRole, setInviteRole] = useState<'collaborator' | 'user'>('user');
    const [invitations, setInvitations] = useState<any[]>([]);
    const [inviting, setInviting] = useState(false);
    const [showInviteSuccess, setShowInviteSuccess] = useState(false);
    const [lastInviteData, setLastInviteData] = useState<{ link: string; code: string; email: string } | null>(null);
    const [copySuccess, setCopySuccess] = useState<string | null>(null);

    const [saving, setSaving] = useState(false);
    const currentUser = authClient.getUser();

    // Edit states
    const [editTitle, setEditTitle] = useState('');
    const [editDesc, setEditDesc] = useState('');
    const [editColor, setEditColor] = useState('blue');
    const [editIcon, setEditIcon] = useState('📚');

    useEffect(() => {
        fetchCollection();
        fetchMembers();
        if (userRole === 'owner' || userRole === 'collaborator') {
            fetchInvitations();
        }
    }, [collectionId, userRole]);

    const fetchInvitations = async () => {
        try {
            const res = await fetch(`${API_URL}/invitations/collections/${collectionId}`, {
                headers: getAuthHeader()
            });
            const { data } = await res.json();
            setInvitations(data || []);
        } catch (error) {
            console.error('Failed to fetch invitations:', error);
        }
    };

    const fetchCollection = async () => {
        setLoading(true);
        try {
            const url = `${API_URL}/collections/${collectionId}`;
            console.log('Fetching collection from:', url);
            const res = await fetch(url, {
                headers: getAuthHeader()
            });
            if (!res.ok) throw new Error('Failed to fetch collection');
            const { data } = await res.json();
            if (!data) throw new Error('Collection not found');
            setCollection(data);
            setUnits(data?.units || []);

            // Initialize edit states
            setEditTitle(data.title || '');
            setEditDesc(data.description || '');
            setEditColor(data.color || 'blue');
            setEditIcon(data.icon || '📚');

            // Determine user role
            const role = data?.owner_id === currentUser?.id ? 'owner' : null;
            if (role === 'owner') {
                setUserRole('owner');
            } else {
                // Check if user is member
                const memberRes = await fetch(`${API_URL}/collections/${collectionId}/members`, {
                    headers: getAuthHeader()
                });
                if (!memberRes.ok) return;
                const { data: memberData } = await memberRes.json();
                const me = memberData?.find((m: any) => m.user_id === currentUser?.id);
                const finalRole = me?.role || null;
                setUserRole(finalRole);

                // If user is a 'user' (learner), default to members tab to avoid empty state
                if (finalRole === 'user' && adminMode === 'content') {
                    setAdminMode('members');
                }
            }
        } catch (error) {
            console.error('Failed to fetch collection:', error);
        }
        setLoading(false);
    };

    const handleCopy = (text: string, id: string) => {
        navigator.clipboard.writeText(text);
        setCopySuccess(id);
        setTimeout(() => setCopySuccess(null), 2000);
    };

    const fetchMembers = async () => {
        try {
            const res = await fetch(`${API_URL}/collections/${collectionId}/members`, {
                headers: getAuthHeader()
            });
            const { data } = await res.json();
            setMembers(data || []);
        } catch (error) {
            console.error('Failed to fetch members:', error);
        }
    };

    // Check if current user can edit
    const canEdit = userRole === 'owner' || userRole === 'collaborator';
    const isOwner = userRole === 'owner';

    // ============ UNIT CRUD ============
    const addUnit = async () => {
        if (!newUnitTitle.trim()) return;
        setSaving(true);
        try {
            const res = await fetch(`${API_URL}/collections/${collectionId}/units`, {
                method: 'POST',
                headers: getAuthHeader(),
                body: JSON.stringify({ title: newUnitTitle, color: newUnitColor })
            });
            const { data } = await res.json();
            setUnits(prev => [...prev, { ...data, lessons: [] }]);
            setNewUnitTitle('');
            setShowAddUnit(false);
        } catch (error) {
            console.error('Failed to add unit:', error);
        }
        setSaving(false);
    };

    const deleteUnit = async (unitId: string) => {
        if (!confirm('确定删除此单元及其所有课程和题目吗？')) return;
        try {
            await fetch(`${API_URL}/collections/units/${unitId}`, {
                method: 'DELETE',
                headers: getAuthHeader()
            });
            setUnits(prev => prev.filter(u => u.id !== unitId));
        } catch (error) {
            console.error('Failed to delete unit:', error);
        }
    };

    // ============ LESSON CRUD ============
    const addLesson = async (unitId: string) => {
        if (!newLessonTitle.trim()) return;
        setSaving(true);
        try {
            const res = await fetch(`${API_URL}/collections/units/${unitId}/lessons`, {
                method: 'POST',
                headers: getAuthHeader(),
                body: JSON.stringify({ title: newLessonTitle })
            });
            const { data } = await res.json();
            setUnits(prev => prev.map(u =>
                u.id === unitId
                    ? { ...u, lessons: [...u.lessons, { ...data, challengeCount: 0 }] }
                    : u
            ));
            setNewLessonTitle('');
            setAddingLessonToUnit(null);
        } catch (error) {
            console.error('Failed to add lesson:', error);
        }
        setSaving(false);
    };

    const deleteLesson = async (unitId: string, lessonId: string) => {
        if (!confirm('确定删除此课程吗？')) return;
        try {
            await fetch(`${API_URL}/collections/lessons/${lessonId}`, {
                method: 'DELETE',
                headers: getAuthHeader()
            });
            setUnits(prev => prev.map(u =>
                u.id === unitId
                    ? { ...u, lessons: u.lessons.filter(l => l.id !== lessonId) }
                    : u
            ));
        } catch (error) {
            console.error('Failed to delete lesson:', error);
        }
    };

    // ============ CHALLENGE CRUD ============
    const fetchLessonChallenges = async (lessonId: string) => {
        if (lessonChallenges[lessonId]) return;
        try {
            const res = await fetch(`${API_URL}/collections/lessons/${lessonId}`, {
                headers: getAuthHeader()
            });
            const { data } = await res.json();
            setLessonChallenges(prev => ({ ...prev, [lessonId]: data?.challenges || [] }));
        } catch (error) {
            console.error('Failed to fetch challenges:', error);
        }
    };

    const addChallenge = async (lessonId: string) => {
        if (!newChallenge.question.trim() || !newChallenge.correct_answer.trim()) return;
        setSaving(true);
        try {
            const res = await fetch(`${API_URL}/collections/lessons/${lessonId}/challenges`, {
                method: 'POST',
                headers: getAuthHeader(),
                body: JSON.stringify({
                    ...newChallenge,
                    options: newChallenge.options.filter(o => o.trim())
                })
            });
            const { data } = await res.json();
            setLessonChallenges(prev => ({
                ...prev,
                [lessonId]: [...(prev[lessonId] || []), data]
            }));
            setNewChallenge({
                type: 'SINGLE_CHOICE',
                question: '',
                correct_answer: '',
                options: ['', '', '', ''],
                explanation: ''
            });
            setAddingChallengeToLesson(null);

            // Update challenge count
            setUnits(prev => prev.map(u => ({
                ...u,
                lessons: u.lessons.map(l =>
                    l.id === lessonId ? { ...l, challengeCount: (l.challengeCount || 0) + 1 } : l
                )
            })));
        } catch (error) {
            console.error('Failed to add challenge:', error);
        }
        setSaving(false);
    };

    const deleteChallenge = async (lessonId: string, challengeId: string) => {
        try {
            await fetch(`${API_URL}/collections/challenges/${challengeId}`, {
                method: 'DELETE',
                headers: getAuthHeader()
            });
            setLessonChallenges(prev => ({
                ...prev,
                [lessonId]: (prev[lessonId] || []).filter((c: any) => c.id !== challengeId)
            }));
            setUnits(prev => prev.map(u => ({
                ...u,
                lessons: u.lessons.map(l =>
                    l.id === lessonId ? { ...l, challengeCount: Math.max(0, (l.challengeCount || 1) - 1) } : l
                )
            })));
        } catch (error) {
            console.error('Failed to delete challenge:', error);
        }
    };

    const batchSaveChallenges = async (lessonId: string, challenges: any[]) => {
        try {
            // Transform challenges to match DB schema (camelCase -> snake_case)
            const formattedChallenges = challenges.map(ch => ({
                ...ch,
                type: ch.type || 'SINGLE_CHOICE',
                question: ch.question || 'New Question',
                correct_answer: ch.correct_answer || ch.correctAnswer || '',
                options: ch.options || [],
                explanation: ch.explanation || '',
                image_url: ch.image_url || ch.imageUrl || null
            }));

            const res = await fetch(`${API_URL}/collections/lessons/${lessonId}/challenges/batch`, {
                method: 'POST',
                headers: getAuthHeader(),
                body: JSON.stringify({ challenges: formattedChallenges })
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || 'Batch save failed');
            }

            const { count } = await res.json();

            setLessonChallenges(prev => {
                const newState = { ...prev };
                delete newState[lessonId]; // Force refetch
                return newState;
            });

            setUnits(prev => prev.map(u => ({
                ...u,
                lessons: u.lessons.map(l =>
                    l.id === lessonId ? { ...l, challengeCount: (l.challengeCount || 0) + count } : l
                )
            })));

        } catch (error) {
            console.error('Failed to batch save:', error);
            throw error;
        }
    };

    // ============ MEMBER MANAGEMENT ============
    const inviteMember = async () => {
        if (!inviteEmail.trim()) return;
        setInviting(true);
        try {
            const res = await fetch(`${API_URL}/invitations/collections/${collectionId}/create`, {
                method: 'POST',
                headers: getAuthHeader(),
                body: JSON.stringify({
                    email: inviteEmail,
                    role: inviteRole
                })
            });
            if (res.ok) {
                const data = await res.json();
                const inviteCode = data.inviteCode || data.data?.invite_code;
                const inviteLink = data.inviteLink;

                setLastInviteData({
                    link: inviteLink,
                    code: inviteCode,
                    email: inviteEmail
                });
                setInviteEmail('');
                setShowInviteModal(false);
                setShowInviteSuccess(true);
                fetchInvitations();
            } else {
                const { error } = await res.json();
                alert(error || '邀请失败');
            }
        } catch (error) {
            console.error('Failed to invite:', error);
        }
        setInviting(false);
    };

    const deleteInvitation = async (id: string) => {
        if (!confirm('确定删除此邀请吗？')) return;
        try {
            await fetch(`${API_URL}/invitations/${id}`, {
                method: 'DELETE',
                headers: getAuthHeader()
            });
            setInvitations(prev => prev.filter(i => i.id !== id));
        } catch (error) {
            console.error('Failed to delete invitation:', error);
        }
    };

    const removeMember = async (userId: string) => {
        if (!confirm('确定移除此成员吗？')) return;
        try {
            await fetch(`${API_URL}/collections/${collectionId}/members/${userId}`, {
                method: 'DELETE',
                headers: getAuthHeader()
            });
            setMembers(prev => prev.filter(m => m.user_id !== userId));
        } catch (error) {
            console.error('Failed to remove member:', error);
        }
    };

    // ============ SETTINGS HANDLERS ============
    const handleUpdateCollection = async () => {
        if (!editTitle.trim()) return;
        setSaving(true);
        try {
            const res = await fetch(`${API_URL}/collections/${collectionId}`, {
                method: 'PUT',
                headers: getAuthHeader(),
                body: JSON.stringify({
                    title: editTitle,
                    description: editDesc,
                    color: editColor,
                    icon: editIcon
                })
            });
            if (res.ok) {
                const { data } = await res.json();
                setCollection(data);
                alert('设置已保存');
            }
        } catch (error) {
            console.error('Failed to update collection:', error);
        }
        setSaving(false);
    };

    const handleDeleteCollection = async () => {
        if (!confirm('警告：确定要删除此题目集吗？\n\n此操作将永久删除所有包含的课程和题目数据，且无法恢复！')) return;

        try {
            const res = await fetch(`${API_URL}/collections/${collectionId}`, {
                method: 'DELETE',
                headers: getAuthHeader()
            });

            if (res.ok) {
                onBack(); // Redirect to list
            } else {
                alert('删除失败，请重试');
            }
        } catch (error) {
            console.error('Failed to delete collection:', error);
            alert('操作失败');
        }
    };

    const getRoleLabel = (role: string) => {
        switch (role) {
            case 'owner': return '作者';
            case 'collaborator': return '协作者';
            case 'user': return '用户';
            default: return role;
        }
    };

    const getRoleIcon = (role: string) => {
        switch (role) {
            case 'owner': return <Crown size={14} className="text-yellow-500" />;
            case 'collaborator': return <Users size={14} className="text-blue-500" />;
            default: return <User size={14} className="text-gray-500" />;
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Loader2 className="animate-spin text-blue-500" size={32} />
            </div>
        );
    }

    const collaborators = members.filter(m => m.role === 'owner' || m.role === 'collaborator');
    const users = members.filter(m => m.role === 'user');

    return (
        <div className="pb-8">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-500 to-purple-500 text-white px-4 py-4">
                <div className="max-w-6xl mx-auto">
                    <button onClick={onBack} className="text-white/80 hover:text-white mb-3 flex items-center gap-2">
                        <ArrowLeft size={18} /> 返回题目集列表
                    </button>
                    <div className="flex items-center gap-4">
                        <span className="text-4xl">{collection?.icon}</span>
                        <div>
                            <h1 className="text-2xl font-bold">{collection?.title}</h1>
                            <p className="text-white/70 text-sm">
                                {getRoleLabel(userRole || '')} · {units.length} 单元 · {members.length} 成员
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Tab Navigation */}
            <div className="border-b border-gray-200 bg-white sticky top-0 z-10">
                <div className="max-w-6xl mx-auto px-4">
                    <div className="flex gap-1 overflow-x-auto py-2">
                        {canEdit && (
                            <>
                                <button
                                    onClick={() => setAdminMode('content')}
                                    className={`px-4 py-2 rounded-lg font-bold text-sm flex gap-2 items-center whitespace-nowrap ${adminMode === 'content' ? 'bg-blue-100 text-blue-600' : 'text-gray-500 hover:bg-gray-100'}`}
                                >
                                    <BookOpen size={16} /> 内容管理
                                </button>
                                <button
                                    onClick={() => setAdminMode('table')}
                                    className={`px-4 py-2 rounded-lg font-bold text-sm flex gap-2 items-center whitespace-nowrap ${adminMode === 'table' ? 'bg-indigo-100 text-indigo-600' : 'text-gray-500 hover:bg-gray-100'}`}
                                >
                                    <Table2 size={16} /> 表格管理
                                </button>
                                <button
                                    onClick={() => setAdminMode('generate')}
                                    className={`px-4 py-2 rounded-lg font-bold text-sm flex gap-2 items-center whitespace-nowrap ${adminMode === 'generate' ? 'bg-orange-100 text-orange-600' : 'text-gray-500 hover:bg-gray-100'}`}
                                >
                                    <Zap size={16} /> AI 生成
                                </button>
                            </>
                        )}
                        <button
                            onClick={() => setAdminMode('members')}
                            className={`px-4 py-2 rounded-lg font-bold text-sm flex gap-2 items-center whitespace-nowrap ${adminMode === 'members' ? 'bg-pink-100 text-pink-600' : 'text-gray-500 hover:bg-gray-100'}`}
                        >
                            <Users size={16} /> 成员管理
                        </button>
                        {isOwner && (
                            <button
                                onClick={() => setAdminMode('settings')}
                                className={`px-4 py-2 rounded-lg font-bold text-sm flex gap-2 items-center whitespace-nowrap ${adminMode === 'settings' ? 'bg-gray-200 text-gray-800' : 'text-gray-500 hover:bg-gray-100'}`}
                            >
                                <SettingsIcon size={16} /> 设置
                            </button>
                        )}
                        {canEdit && (
                            <>
                                <button
                                    onClick={() => setAdminMode('library')}
                                    className={`px-4 py-2 rounded-lg font-bold text-sm flex gap-2 items-center whitespace-nowrap ${adminMode === 'library' ? 'bg-purple-100 text-purple-600' : 'text-gray-500 hover:bg-gray-100'}`}
                                >
                                    <Library size={16} /> 知识库
                                </button>
                                <button
                                    onClick={() => setAdminMode('ai_settings')}
                                    className={`px-4 py-2 rounded-lg font-bold text-sm flex gap-2 items-center whitespace-nowrap ${adminMode === 'ai_settings' ? 'bg-gray-200 text-gray-800' : 'text-gray-500 hover:bg-gray-100'}`}
                                >
                                    <SettingsIcon size={16} /> AI 设置
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>

            <div className="max-w-6xl mx-auto p-4">
                {/* ============ CONTENT MANAGEMENT ============ */}
                {adminMode === 'content' && canEdit && (
                    <div>
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-lg font-bold">单元与课程</h2>
                            <button
                                onClick={() => setShowAddUnit(true)}
                                className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2"
                            >
                                <Plus size={18} /> 添加单元
                            </button>
                        </div>

                        {units.length === 0 ? (
                            <div className="text-center py-16 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
                                <BookOpen className="mx-auto text-gray-300 mb-4" size={48} />
                                <h3 className="text-lg font-bold text-gray-700 mb-2">暂无内容</h3>
                                <p className="text-gray-500 mb-4">添加第一个单元开始创建内容</p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {units.map((unit, unitIdx) => {
                                    const colorClass = COLORS.find(c => c.name === unit.color)?.bg || 'bg-blue-500';
                                    const isExpanded = expandedUnit === unit.id;

                                    return (
                                        <div key={unit.id} className="bg-white rounded-2xl border-2 border-gray-200 overflow-hidden">
                                            <div
                                                className="p-4 flex items-center justify-between cursor-pointer hover:bg-gray-50"
                                                onClick={() => setExpandedUnit(isExpanded ? null : unit.id)}
                                            >
                                                <div className="flex items-center gap-3">
                                                    <div className={`w-10 h-10 ${colorClass} rounded-xl flex items-center justify-center text-white font-bold`}>
                                                        {unitIdx + 1}
                                                    </div>
                                                    <div>
                                                        <h3 className="font-bold text-gray-800">{unit.title}</h3>
                                                        <p className="text-sm text-gray-500">{unit.lessons.length} 课程</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); deleteUnit(unit.id); }}
                                                        className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                    {isExpanded ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
                                                </div>
                                            </div>

                                            {isExpanded && (
                                                <div className="border-t border-gray-100 p-4 bg-gray-50">
                                                    {unit.lessons.map((lesson, lessonIdx) => {
                                                        const isLessonExpanded = expandedLesson === lesson.id;
                                                        return (
                                                            <div key={lesson.id} className="bg-white rounded-xl border border-gray-200 mb-2">
                                                                <div
                                                                    className="p-3 flex items-center justify-between cursor-pointer hover:bg-gray-50"
                                                                    onClick={() => {
                                                                        setExpandedLesson(isLessonExpanded ? null : lesson.id);
                                                                        if (!isLessonExpanded) fetchLessonChallenges(lesson.id);
                                                                    }}
                                                                >
                                                                    <div className="flex items-center gap-3">
                                                                        <div className="w-6 h-6 bg-gray-100 rounded-lg flex items-center justify-center text-sm font-bold text-gray-600">
                                                                            {lessonIdx + 1}
                                                                        </div>
                                                                        <span className="font-medium">{lesson.title}</span>
                                                                        <span className="text-xs text-gray-400">({lesson.challengeCount || 0} 题)</span>
                                                                    </div>
                                                                    <div className="flex items-center gap-2">
                                                                        <button
                                                                            onClick={(e) => { e.stopPropagation(); deleteLesson(unit.id, lesson.id); }}
                                                                            className="p-1 text-red-500 hover:bg-red-50 rounded"
                                                                        >
                                                                            <Trash2 size={14} />
                                                                        </button>
                                                                        {isLessonExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                                                    </div>
                                                                </div>

                                                                {isLessonExpanded && (
                                                                    <div className="border-t border-gray-100 p-3 bg-gray-50">
                                                                        {(lessonChallenges[lesson.id] || []).map((ch: any, chIdx: number) => (
                                                                            <div key={ch.id} className="flex items-start gap-2 p-2 bg-white rounded-lg border border-gray-100 mb-2">
                                                                                <span className="text-xs text-gray-400 mt-1">Q{chIdx + 1}</span>
                                                                                <div className="flex-1 text-sm">
                                                                                    <p className="text-gray-800">{ch.question}</p>
                                                                                    <p className="text-green-600 text-xs mt-1">答案: {ch.correct_answer}</p>
                                                                                </div>
                                                                                <button
                                                                                    onClick={() => deleteChallenge(lesson.id, ch.id)}
                                                                                    className="p-1 text-red-400 hover:text-red-600"
                                                                                >
                                                                                    <Trash2 size={12} />
                                                                                </button>
                                                                            </div>
                                                                        ))}
                                                                        <button
                                                                            onClick={() => setAddingChallengeToLesson(lesson.id)}
                                                                            className="w-full py-2 border-2 border-dashed border-gray-200 rounded-lg text-gray-400 hover:border-blue-300 hover:text-blue-500 text-sm"
                                                                        >
                                                                            + 添加题目
                                                                        </button>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                    <button
                                                        onClick={() => setAddingLessonToUnit(unit.id)}
                                                        className="w-full py-2 border-2 border-dashed border-gray-200 rounded-lg text-gray-400 hover:border-blue-300 hover:text-blue-500"
                                                    >
                                                        + 添加课程
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* ============ TABLE MANAGEMENT ============ */}
                {adminMode === 'table' && canEdit && (
                    <CollectionTableView
                        collectionId={collectionId}
                        onRefresh={fetchCollection}
                    />
                )}

                {/* ============ AI GENERATION ============ */}
                {adminMode === 'generate' && canEdit && (
                    <AdminGenerator
                        units={units.map(u => ({
                            id: u.id,
                            title: u.title,
                            color: u.color,
                            lessons: u.lessons.map(l => ({
                                id: l.id,
                                title: l.title,
                                challenges: []
                            }))
                        })) as Unit[]}
                        setUnits={() => { }}
                        knowledgeBase={knowledgeBase}
                        setKnowledgeBase={setKnowledgeBase}
                        userId={currentUser?.id}
                        onResetLibrarySelection={() => { }}
                        onSaveChallenges={batchSaveChallenges}
                        additionalTaskMetadata={{ collectionId }}
                    />
                )}

                {/* ============ KNOWLEDGE LIBRARY ============ */}
                {adminMode === 'library' && canEdit && (
                    <AdminLibrary
                        knowledgeBase={knowledgeBase}
                        setKnowledgeBase={setKnowledgeBase}
                        onUseItem={() => setAdminMode('generate')}
                    />
                )}

                {/* ============ AI SETTINGS ============ */}
                {adminMode === 'ai_settings' && canEdit && (
                    <PersonalAISettings userId={currentUser?.id} />
                )}

                {/* ============ MEMBER MANAGEMENT ============ */}
                {adminMode === 'members' && (
                    <div>
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-lg font-bold">成员管理</h2>
                            {(isOwner || userRole === 'collaborator') && (
                                <button
                                    onClick={() => setShowInviteModal(true)}
                                    className="bg-pink-500 hover:bg-pink-600 text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2"
                                >
                                    <UserPlus size={18} /> 邀请成员
                                </button>
                            )}
                        </div>

                        {/* Collaborators Section */}
                        <div className="mb-8">
                            <h3 className="font-bold text-gray-700 mb-3 flex items-center gap-2">
                                <Crown size={16} className="text-yellow-500" /> 管理团队 ({collaborators.length})
                            </h3>
                            <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
                                {collaborators.map(member => (
                                    <div key={member.user_id} className="p-4 flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center text-white font-bold">
                                                {member.user_email?.charAt(0).toUpperCase()}
                                            </div>
                                            <div>
                                                <div className="font-medium flex items-center gap-2">
                                                    {member.user_email}
                                                    {getRoleIcon(member.role)}
                                                </div>
                                                <div className="text-xs text-gray-400">{getRoleLabel(member.role)}</div>
                                            </div>
                                        </div>
                                        {isOwner && member.role !== 'owner' && (
                                            <button
                                                onClick={() => removeMember(member.user_id)}
                                                className="text-red-500 hover:bg-red-50 p-2 rounded-lg"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Users Section */}
                        <div>
                            <h3 className="font-bold text-gray-700 mb-3 flex items-center gap-2">
                                <User size={16} className="text-gray-500" /> 学习用户 ({users.length})
                            </h3>
                            {users.length === 0 ? (
                                <div className="text-center py-8 bg-gray-50 rounded-xl text-gray-400">
                                    暂无用户
                                </div>
                            ) : (
                                <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
                                    {users.map(member => (
                                        <div key={member.user_id} className="p-4 flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 bg-gray-400 rounded-full flex items-center justify-center text-white font-bold">
                                                    {member.user_email?.charAt(0).toUpperCase()}
                                                </div>
                                                <div>
                                                    <div className="font-medium">{member.user_email}</div>
                                                    <div className="text-xs text-gray-400">用户</div>
                                                </div>
                                            </div>
                                            {(isOwner || userRole === 'collaborator') && (
                                                <button
                                                    onClick={() => removeMember(member.user_id)}
                                                    className="text-red-500 hover:bg-red-50 p-2 rounded-lg"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Active Invitations Section (Owner Only) */}
                        {isOwner && invitations.length > 0 && (
                            <div className="mt-8">
                                <h3 className="font-bold text-gray-700 mb-3 flex items-center gap-2">
                                    <Mail size={16} className="text-pink-500" /> 待处理邀请 ({invitations.length})
                                </h3>
                                <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
                                    {invitations.map(invite => (
                                        <div key={invite.id} className="p-4 flex items-center justify-between">
                                            <div className="flex-1">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-medium text-gray-800">{invite.invited_email}</span>
                                                    <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-500 rounded-full">
                                                        {invite.role === 'collaborator' ? '协作者' : '学习用户'}
                                                    </span>
                                                </div>
                                                <div className="text-xs text-gray-400 mt-1 flex items-center gap-3">
                                                    <span>邀请码: {invite.invite_code}</span>
                                                    <span>使用次数: {invite.used_count}/{invite.max_uses}</span>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => {
                                                        const link = `${window.location.origin}?invite=${invite.invite_code}`;
                                                        handleCopy(link, `link-${invite.id}`);
                                                    }}
                                                    className="p-2 text-blue-500 hover:bg-blue-50 rounded-lg relative"
                                                    title="复制链接"
                                                >
                                                    {copySuccess === `link-${invite.id}` ? <Check size={16} /> : <Copy size={16} />}
                                                    {copySuccess === `link-${invite.id}` && (
                                                        <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-[10px] py-1 px-2 rounded whitespace-nowrap animate-in fade-in slide-in-from-bottom-1">
                                                            已复制
                                                        </span>
                                                    )}
                                                </button>
                                                <button
                                                    onClick={() => deleteInvitation(invite.id)}
                                                    className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                                                    title="删除邀请"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* ============ SETTINGS ============ */}
                {/* ============ SETTINGS ============ */}
                {adminMode === 'settings' && isOwner && (
                    <div className="space-y-6">
                        <div className="bg-white p-6 rounded-2xl border-2 border-gray-200 shadow-sm">
                            <h3 className="font-bold text-lg mb-6 flex items-center gap-2">
                                <SettingsIcon className="text-gray-400" /> 基本设置
                            </h3>

                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-bold text-gray-700 mb-1">题目集名称</label>
                                    <input
                                        type="text"
                                        value={editTitle}
                                        onChange={e => setEditTitle(e.target.value)}
                                        className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 outline-none transition"
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-bold text-gray-700 mb-1">简介</label>
                                    <textarea
                                        value={editDesc}
                                        onChange={e => setEditDesc(e.target.value)}
                                        rows={3}
                                        className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 outline-none transition resize-none"
                                        placeholder="一句话描述这个题目集..."
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">图标 (Emoji)</label>
                                        <input
                                            type="text"
                                            value={editIcon}
                                            onChange={e => setEditIcon(e.target.value)}
                                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-center text-2xl"
                                            maxLength={2}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">主题色</label>
                                        <div className="flex gap-2 p-2 border-2 border-gray-200 rounded-xl bg-white h-[52px] items-center">
                                            {COLORS.map(c => (
                                                <button
                                                    key={c.name}
                                                    onClick={() => setEditColor(c.name)}
                                                    className={`w-8 h-8 rounded-full ${c.bg} ${editColor === c.name ? 'ring-2 ring-offset-2 ring-gray-400 scale-110' : 'hover:scale-110'} transition`}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                <div className="pt-4 flex justify-end">
                                    <button
                                        onClick={handleUpdateCollection}
                                        disabled={saving || !editTitle.trim()}
                                        className="bg-black text-white px-6 py-3 rounded-xl font-bold hover:bg-gray-800 transition disabled:opacity-50 flex items-center gap-2"
                                    >
                                        {saving ? <Loader2 className="animate-spin" /> : <Check size={18} />}
                                        保存更改
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Danger Zone */}
                        <div className="bg-red-50 p-6 rounded-2xl border-2 border-red-100">
                            <h3 className="font-bold text-lg mb-2 text-red-600 flex items-center gap-2">
                                <Trash2 size={20} /> 危险区域
                            </h3>
                            <p className="text-red-500 text-sm mb-4">
                                删除题目集将永久删除所有单元、课程和题目，此操作无法撤销。
                            </p>
                            <button
                                onClick={handleDeleteCollection}
                                className="bg-white border-2 border-red-200 text-red-500 px-6 py-3 rounded-xl font-bold hover:bg-red-500 hover:text-white transition flex items-center gap-2"
                            >
                                <Trash2 size={18} />
                                删除此题目集
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* ============ MODALS ============ */}
            {/* Add Unit Modal */}
            {showAddUnit && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl w-full max-w-md p-6">
                        <h3 className="text-lg font-bold mb-4">添加单元</h3>
                        <input
                            type="text"
                            value={newUnitTitle}
                            onChange={e => setNewUnitTitle(e.target.value)}
                            placeholder="单元标题"
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl mb-4"
                            autoFocus
                        />
                        <div className="flex gap-2 mb-4">
                            {COLORS.map(c => (
                                <button
                                    key={c.name}
                                    onClick={() => setNewUnitColor(c.name)}
                                    className={`w-8 h-8 rounded-full ${c.bg} ${newUnitColor === c.name ? 'ring-2 ring-offset-2 ring-gray-400' : ''}`}
                                />
                            ))}
                        </div>
                        <div className="flex gap-3">
                            <button onClick={() => setShowAddUnit(false)} className="flex-1 py-2 border-2 border-gray-200 rounded-xl font-bold">
                                取消
                            </button>
                            <button onClick={addUnit} disabled={saving} className="flex-1 py-2 bg-blue-500 text-white rounded-xl font-bold disabled:opacity-50">
                                {saving ? <Loader2 size={16} className="animate-spin mx-auto" /> : '添加'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add Lesson Modal */}
            {addingLessonToUnit && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl w-full max-w-md p-6">
                        <h3 className="text-lg font-bold mb-4">添加课程</h3>
                        <input
                            type="text"
                            value={newLessonTitle}
                            onChange={e => setNewLessonTitle(e.target.value)}
                            placeholder="课程标题"
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl mb-4"
                            autoFocus
                        />
                        <div className="flex gap-3">
                            <button onClick={() => setAddingLessonToUnit(null)} className="flex-1 py-2 border-2 border-gray-200 rounded-xl font-bold">
                                取消
                            </button>
                            <button onClick={() => addLesson(addingLessonToUnit)} disabled={saving} className="flex-1 py-2 bg-blue-500 text-white rounded-xl font-bold disabled:opacity-50">
                                {saving ? <Loader2 size={16} className="animate-spin mx-auto" /> : '添加'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add Challenge Modal */}
            {addingChallengeToLesson && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl w-full max-w-lg p-6 my-8">
                        <h3 className="text-lg font-bold mb-4">添加题目</h3>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-1">题目类型</label>
                                <select
                                    value={newChallenge.type}
                                    onChange={e => setNewChallenge(p => ({ ...p, type: e.target.value }))}
                                    className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl"
                                >
                                    <option value="SINGLE_CHOICE">单选题</option>
                                    <option value="FILL_BLANK">填空题</option>
                                    <option value="TRUE_FALSE">判断题</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-1">题目</label>
                                <textarea
                                    value={newChallenge.question}
                                    onChange={e => setNewChallenge(p => ({ ...p, question: e.target.value }))}
                                    placeholder="输入题目内容..."
                                    rows={3}
                                    className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl resize-none"
                                />
                            </div>
                            {newChallenge.type === 'SINGLE_CHOICE' && (
                                <div>
                                    <label className="block text-sm font-bold text-gray-700 mb-1">选项</label>
                                    {newChallenge.options.map((opt, idx) => (
                                        <input
                                            key={idx}
                                            type="text"
                                            value={opt}
                                            onChange={e => {
                                                const opts = [...newChallenge.options];
                                                opts[idx] = e.target.value;
                                                setNewChallenge(p => ({ ...p, options: opts }));
                                            }}
                                            placeholder={`选项 ${String.fromCharCode(65 + idx)}`}
                                            className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl mb-2"
                                        />
                                    ))}
                                </div>
                            )}
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-1">正确答案</label>
                                <input
                                    type="text"
                                    value={newChallenge.correct_answer}
                                    onChange={e => setNewChallenge(p => ({ ...p, correct_answer: e.target.value }))}
                                    placeholder="输入正确答案"
                                    className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-1">解释（可选）</label>
                                <textarea
                                    value={newChallenge.explanation}
                                    onChange={e => setNewChallenge(p => ({ ...p, explanation: e.target.value }))}
                                    placeholder="解释答案..."
                                    rows={2}
                                    className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl resize-none"
                                />
                            </div>
                        </div>
                        <div className="flex gap-3 mt-6">
                            <button onClick={() => setAddingChallengeToLesson(null)} className="flex-1 py-2 border-2 border-gray-200 rounded-xl font-bold">
                                取消
                            </button>
                            <button
                                onClick={() => addChallenge(addingChallengeToLesson)}
                                disabled={saving || !newChallenge.question.trim() || !newChallenge.correct_answer.trim()}
                                className="flex-1 py-2 bg-blue-500 text-white rounded-xl font-bold disabled:opacity-50"
                            >
                                {saving ? <Loader2 size={16} className="animate-spin mx-auto" /> : '添加'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Invite Modal */}
            {showInviteModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl w-full max-w-md p-6">
                        <h3 className="text-lg font-bold mb-4">邀请成员</h3>
                        <input
                            type="email"
                            value={inviteEmail}
                            onChange={e => setInviteEmail(e.target.value)}
                            placeholder="输入邮箱地址"
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl mb-4"
                            autoFocus
                        />
                        <div className="mb-4">
                            <label className="block text-sm font-bold text-gray-700 mb-2">邀请为</label>
                            <div className="flex gap-3">
                                {isOwner && (
                                    <button
                                        onClick={() => setInviteRole('collaborator')}
                                        className={`flex-1 p-3 rounded-xl border-2 flex flex-col items-center gap-1 ${inviteRole === 'collaborator' ? 'border-blue-500 bg-blue-50' : 'border-gray-200'}`}
                                    >
                                        <Users size={20} className="text-blue-500" />
                                        <span className="font-bold text-sm">协作者</span>
                                        <span className="text-xs text-gray-400">可编辑内容</span>
                                    </button>
                                )}
                                <button
                                    onClick={() => setInviteRole('user')}
                                    className={`flex-1 p-3 rounded-xl border-2 flex flex-col items-center gap-1 ${inviteRole === 'user' ? 'border-green-500 bg-green-50' : 'border-gray-200'}`}
                                >
                                    <User size={20} className="text-green-500" />
                                    <span className="font-bold text-sm">用户</span>
                                    <span className="text-xs text-gray-400">仅学习</span>
                                </button>
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <button onClick={() => setShowInviteModal(false)} className="flex-1 py-2 border-2 border-gray-200 rounded-xl font-bold">
                                取消
                            </button>
                            <button onClick={inviteMember} disabled={inviting || !inviteEmail.trim()} className="flex-1 py-2 bg-pink-500 text-white rounded-xl font-bold disabled:opacity-50">
                                {inviting ? <Loader2 size={16} className="animate-spin mx-auto" /> : '发送邀请'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Invite Success Modal */}
            {showInviteSuccess && lastInviteData && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
                    <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-300">
                        <div className="bg-gradient-to-br from-pink-500 to-rose-500 p-8 text-center text-white relative">
                            <div className="w-16 h-16 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center mx-auto mb-4 border border-white/30">
                                <Sparkles className="text-white" size={32} />
                            </div>
                            <h2 className="text-2xl font-bold">邀请已创建!</h2>
                            <p className="text-pink-100 mt-1 opacity-90">已发送给 {lastInviteData.email}</p>
                        </div>

                        <div className="p-6 space-y-6">
                            <div className="space-y-4">
                                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">邀请码</label>
                                    <div className="flex items-center justify-between">
                                        <span className="text-xl font-mono font-bold text-gray-800 tracking-wider">
                                            {lastInviteData.code}
                                        </span>
                                        <button
                                            onClick={() => handleCopy(lastInviteData.code, 'success-code')}
                                            className="p-2 text-pink-500 hover:bg-pink-50 rounded-xl transition-colors relative"
                                        >
                                            {copySuccess === 'success-code' ? <Check size={18} /> : <Copy size={18} />}
                                            {copySuccess === 'success-code' && (
                                                <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-[10px] py-1 px-2 rounded whitespace-nowrap animate-in fade-in slide-in-from-bottom-1">
                                                    已复制
                                                </span>
                                            )}
                                        </button>
                                    </div>
                                </div>

                                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">专属链接</label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            readOnly
                                            value={lastInviteData.link}
                                            className="flex-1 bg-transparent text-sm text-gray-500 outline-none truncate"
                                        />
                                        <button
                                            onClick={() => handleCopy(lastInviteData.link, 'success-link')}
                                            className="p-2 text-pink-500 hover:bg-pink-50 rounded-xl transition-colors shrink-0 relative"
                                        >
                                            {copySuccess === 'success-link' ? <Check size={18} /> : <Copy size={18} />}
                                            {copySuccess === 'success-link' && (
                                                <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-[10px] py-1 px-2 rounded whitespace-nowrap animate-in fade-in slide-in-from-bottom-1">
                                                    已复制
                                                </span>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <button
                                onClick={() => setShowInviteSuccess(false)}
                                className="w-full py-4 bg-gray-900 text-white rounded-2xl font-bold hover:bg-gray-800 transition-colors shadow-lg shadow-gray-200"
                            >
                                完成
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
