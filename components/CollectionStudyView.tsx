
import React, { useState, useEffect } from 'react';
import {
    Plus, Play, BookOpen, ChevronRight, Loader2, FolderOpen,
    ArrowLeft, Trophy, Settings
} from 'lucide-react';
import { authClient } from '../src/authClient';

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
    challengeCount: number;
}

interface CollectionDetail {
    id: string;
    title: string;
    description?: string;
    icon: string;
    color: string;
    owner_id: string;
    is_published: boolean;
    units: CollectionUnit[];
    progress?: {
        xp: number;
        hearts: number;
        streak: number;
        completed_lesson_ids: string[];
    };
}

interface CollectionChallenge {
    id: string;
    type: string;
    question: string;
    correct_answer: string;
    options: string[];
    explanation?: string;
    image_url?: string;
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const getAuthHeader = () => {
    const token = authClient.getToken();
    return {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    };
};

const COLORS: Record<string, { bg: string; light: string; text: string }> = {
    blue: { bg: 'bg-blue-500', light: 'bg-blue-50', text: 'text-blue-600' },
    green: { bg: 'bg-green-500', light: 'bg-green-50', text: 'text-green-600' },
    purple: { bg: 'bg-purple-500', light: 'bg-purple-50', text: 'text-purple-600' },
    orange: { bg: 'bg-orange-500', light: 'bg-orange-50', text: 'text-orange-600' },
    pink: { bg: 'bg-pink-500', light: 'bg-pink-50', text: 'text-pink-600' },
    indigo: { bg: 'bg-indigo-500', light: 'bg-indigo-50', text: 'text-indigo-600' },
};

interface CollectionStudyViewProps {
    collectionId: string;
    onBack: () => void;
    onStartLesson: (collectionId: string, lessonId: string, lessonTitle: string, challenges: CollectionChallenge[]) => void;
    onViewLeaderboard: (collectionId: string) => void;
    onEditCollection: (collectionId: string) => void;
}

export default function CollectionStudyView({
    collectionId,
    onBack,
    onStartLesson,
    onViewLeaderboard,
    onEditCollection
}: CollectionStudyViewProps) {
    const [collection, setCollection] = useState<CollectionDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadingLesson, setLoadingLesson] = useState<string | null>(null);
    const user = authClient.getUser();
    const isOwner = collection?.owner_id === user?.id;

    useEffect(() => {
        fetchCollection();
    }, [collectionId]);

    const fetchCollection = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_URL}/collections/${collectionId}`, {
                headers: getAuthHeader()
            });
            const { data } = await res.json();
            setCollection(data);
        } catch (error) {
            console.error('Failed to fetch collection:', error);
        }
        setLoading(false);
    };

    const startLesson = async (lessonId: string, lessonTitle: string) => {
        setLoadingLesson(lessonId);
        try {
            const res = await fetch(`${API_URL}/collections/lessons/${lessonId}`, {
                headers: getAuthHeader()
            });
            const { data } = await res.json();
            if (data?.challenges?.length > 0) {
                onStartLesson(collectionId, lessonId, lessonTitle, data.challenges);
            } else {
                alert('该课程暂无题目');
            }
        } catch (error) {
            console.error('Failed to load lesson:', error);
        }
        setLoadingLesson(null);
    };

    const getColor = (colorName: string) => COLORS[colorName] || COLORS.blue;

    const completedLessons = collection?.progress?.completed_lesson_ids || [];

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Loader2 className="animate-spin text-blue-500" size={32} />
            </div>
        );
    }

    if (!collection) {
        return (
            <div className="p-8 text-center">
                <p className="text-gray-500">题目集未找到</p>
                <button onClick={onBack} className="mt-4 text-blue-500 hover:underline">返回</button>
            </div>
        );
    }

    const color = getColor(collection.color);

    return (
        <div className="p-4 md:p-8 max-w-4xl mx-auto">
            {/* Header */}
            <div className="mb-8">
                <button
                    onClick={onBack}
                    className="flex items-center gap-2 text-gray-500 hover:text-gray-700 mb-4"
                >
                    <ArrowLeft size={18} /> 返回题目集列表
                </button>

                <div className={`${color.bg} rounded-2xl p-6 text-white`}>
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <span className="text-5xl">{collection.icon}</span>
                            <div>
                                <h1 className="text-2xl font-bold">{collection.title}</h1>
                                {collection.description && (
                                    <p className="text-white/80 mt-1">{collection.description}</p>
                                )}
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <button
                                onClick={() => onViewLeaderboard(collectionId)}
                                className="p-3 bg-white/20 hover:bg-white/30 rounded-xl"
                                title="排行榜"
                            >
                                <Trophy size={20} />
                            </button>
                            {isOwner && (
                                <button
                                    onClick={() => onEditCollection(collectionId)}
                                    className="p-3 bg-white/20 hover:bg-white/30 rounded-xl"
                                    title="编辑"
                                >
                                    <Settings size={20} />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Progress Stats */}
                    {collection.progress && (
                        <div className="flex gap-6 mt-6">
                            <div>
                                <div className="text-2xl font-bold">{collection.progress.xp}</div>
                                <div className="text-white/70 text-sm">经验值</div>
                            </div>
                            <div>
                                <div className="text-2xl font-bold">{collection.progress.streak}</div>
                                <div className="text-white/70 text-sm">连胜</div>
                            </div>
                            <div>
                                <div className="text-2xl font-bold">{completedLessons.length}</div>
                                <div className="text-white/70 text-sm">已完成课程</div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Units & Lessons */}
            {collection.units.length === 0 ? (
                <div className="text-center py-16 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
                    <BookOpen className="mx-auto text-gray-300 mb-4" size={48} />
                    <h3 className="text-lg font-bold text-gray-700 mb-2">暂无内容</h3>
                    <p className="text-gray-500">
                        {isOwner ? '点击右上角"编辑"按钮添加单元和课程' : '作者还未添加内容'}
                    </p>
                </div>
            ) : (
                <div className="space-y-8">
                    {collection.units.map((unit, unitIdx) => {
                        const unitColor = getColor(unit.color);
                        return (
                            <div key={unit.id}>
                                {/* Unit Header */}
                                <div className="flex items-center gap-3 mb-4">
                                    <div className={`w-10 h-10 ${unitColor.bg} rounded-xl flex items-center justify-center text-white font-bold`}>
                                        {unitIdx + 1}
                                    </div>
                                    <div>
                                        <h2 className="font-bold text-gray-800">{unit.title}</h2>
                                        {unit.description && (
                                            <p className="text-sm text-gray-500">{unit.description}</p>
                                        )}
                                    </div>
                                </div>

                                {/* Lessons Grid */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 ml-6 pl-6 border-l-2 border-gray-100">
                                    {unit.lessons.map((lesson, lessonIdx) => {
                                        const isCompleted = completedLessons.includes(lesson.id);
                                        const isLoading = loadingLesson === lesson.id;

                                        return (
                                            <button
                                                key={lesson.id}
                                                onClick={() => startLesson(lesson.id, lesson.title)}
                                                disabled={isLoading || lesson.challengeCount === 0}
                                                className={`p-4 rounded-xl border-2 text-left transition-all ${isCompleted
                                                    ? 'bg-green-50 border-green-200 hover:border-green-300'
                                                    : lesson.challengeCount === 0
                                                        ? 'bg-gray-50 border-gray-200 opacity-50 cursor-not-allowed'
                                                        : 'bg-white border-gray-200 hover:border-blue-300 hover:shadow-md'
                                                    }`}
                                            >
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-3">
                                                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold ${isCompleted ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-600'
                                                            }`}>
                                                            {isCompleted ? '✓' : lessonIdx + 1}
                                                        </div>
                                                        <div>
                                                            <div className="font-medium text-gray-800">{lesson.title}</div>
                                                            <div className="text-xs text-gray-400">{lesson.challengeCount} 题</div>
                                                        </div>
                                                    </div>
                                                    {isLoading ? (
                                                        <Loader2 size={18} className="animate-spin text-blue-500" />
                                                    ) : lesson.challengeCount > 0 ? (
                                                        <Play size={18} className={isCompleted ? 'text-green-500' : 'text-blue-500'} />
                                                    ) : null}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
