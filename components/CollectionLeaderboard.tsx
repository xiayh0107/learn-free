
import React, { useState, useEffect } from 'react';
import { Trophy, Medal, Loader2, ArrowLeft, Zap, Clock } from 'lucide-react';
import { authClient } from '../src/authClient';

interface LeaderboardEntry {
    rank: number;
    user_id: string;
    user_email: string;
    xp: number;
    streak: number;
    completed_lessons: number;
    last_active: number;
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const getAuthHeader = () => {
    const token = authClient.getToken();
    return {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    };
};

interface CollectionLeaderboardProps {
    collectionId: string;
    collectionTitle?: string;
    onBack: () => void;
}

export default function CollectionLeaderboard({ collectionId, collectionTitle, onBack }: CollectionLeaderboardProps) {
    const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [myRank, setMyRank] = useState<number | null>(null);
    const user = authClient.getUser();

    useEffect(() => {
        fetchLeaderboard();
    }, [collectionId]);

    const fetchLeaderboard = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_URL}/marketplace/${collectionId}/leaderboard`, {
                headers: getAuthHeader()
            });
            const { data } = await res.json();
            setEntries(data || []);

            // Find my rank
            const myEntry = data?.find((e: LeaderboardEntry) => e.user_id === user?.id);
            setMyRank(myEntry?.rank || null);
        } catch (error) {
            console.error('Failed to fetch leaderboard:', error);
        }
        setLoading(false);
    };

    const getRankIcon = (rank: number) => {
        if (rank === 1) return <span className="text-yellow-500 text-2xl">🥇</span>;
        if (rank === 2) return <span className="text-gray-400 text-2xl">🥈</span>;
        if (rank === 3) return <span className="text-orange-400 text-2xl">🥉</span>;
        return <span className="text-gray-400 font-bold text-lg">#{rank}</span>;
    };

    const formatLastActive = (timestamp: number) => {
        const diff = Date.now() - timestamp;
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        if (days === 0) return '今天';
        if (days === 1) return '昨天';
        if (days < 7) return `${days}天前`;
        return new Date(timestamp).toLocaleDateString();
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Loader2 className="animate-spin text-blue-500" size={32} />
            </div>
        );
    }

    return (
        <div className="p-4 md:p-8 max-w-2xl mx-auto">
            {/* Header */}
            <div className="mb-6">
                <button onClick={onBack} className="flex items-center gap-2 text-gray-500 hover:text-gray-700 mb-4">
                    <ArrowLeft size={18} /> 返回
                </button>
                <div className="flex items-center gap-3">
                    <Trophy className="text-yellow-500" size={28} />
                    <div>
                        <h1 className="text-2xl font-bold text-gray-800">排行榜</h1>
                        {collectionTitle && (
                            <p className="text-gray-500 text-sm">{collectionTitle}</p>
                        )}
                    </div>
                </div>
            </div>

            {/* My Rank Card */}
            {myRank && (
                <div className="bg-gradient-to-r from-blue-500 to-purple-500 rounded-2xl p-4 mb-6 text-white">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-white/70 text-sm">我的排名</p>
                            <p className="text-3xl font-bold">#{myRank}</p>
                        </div>
                        <div className="text-right">
                            <p className="text-white/70 text-sm">当前经验值</p>
                            <p className="text-2xl font-bold flex items-center justify-end gap-1">
                                <Zap size={18} />
                                {entries.find(e => e.user_id === user?.id)?.xp || 0}
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Leaderboard List */}
            {entries.length === 0 ? (
                <div className="text-center py-16 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
                    <Trophy className="mx-auto text-gray-300 mb-4" size={48} />
                    <h3 className="text-lg font-bold text-gray-700 mb-2">暂无排名</h3>
                    <p className="text-gray-500">还没有用户完成此题目集的学习</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {entries.map((entry) => {
                        const isMe = entry.user_id === user?.id;

                        return (
                            <div
                                key={entry.user_id}
                                className={`flex items-center gap-4 p-4 rounded-xl border-2 ${isMe
                                        ? 'bg-blue-50 border-blue-200'
                                        : entry.rank <= 3
                                            ? 'bg-yellow-50 border-yellow-100'
                                            : 'bg-white border-gray-200'
                                    }`}
                            >
                                {/* Rank */}
                                <div className="w-12 flex items-center justify-center">
                                    {getRankIcon(entry.rank)}
                                </div>

                                {/* Avatar */}
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold ${entry.rank === 1 ? 'bg-yellow-500' :
                                        entry.rank === 2 ? 'bg-gray-400' :
                                            entry.rank === 3 ? 'bg-orange-400' :
                                                'bg-blue-500'
                                    }`}>
                                    {entry.user_email?.charAt(0).toUpperCase() || '?'}
                                </div>

                                {/* Info */}
                                <div className="flex-1 min-w-0">
                                    <div className="font-bold text-gray-800 truncate">
                                        {entry.user_email?.replace(/(.{3}).*(@.*)/, '$1***$2')}
                                        {isMe && <span className="ml-2 text-xs text-blue-500 bg-blue-100 px-2 py-0.5 rounded-full">我</span>}
                                    </div>
                                    <div className="flex items-center gap-3 text-xs text-gray-500">
                                        <span>{entry.completed_lessons} 课程完成</span>
                                        <span className="flex items-center gap-1">
                                            <Clock size={10} /> {formatLastActive(entry.last_active)}
                                        </span>
                                    </div>
                                </div>

                                {/* XP */}
                                <div className="text-right">
                                    <div className="text-lg font-bold text-gray-800 flex items-center gap-1">
                                        <Zap size={16} className="text-yellow-500" />
                                        {entry.xp}
                                    </div>
                                    <div className="text-xs text-orange-500">🔥 {entry.streak}</div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
