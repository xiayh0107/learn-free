
import React, { useState, useEffect } from 'react';
import {
    Search, Filter, TrendingUp, Clock, Users, Copy,
    ChevronRight, Loader2, BookOpen, Star, Globe, X, ChevronDown
} from 'lucide-react';
import { authClient } from '../src/authClient';

interface MarketplaceCollection {
    id: string;
    owner_id: string;
    owner_email: string;
    title: string;
    description?: string;
    color: string;
    icon: string;
    fork_count: number;
    user_count: number;
    unit_count: number;
    member_count: number;
    userStatus: string | null;
    published_at: number;
}

interface CollectionPreview {
    id: string;
    title: string;
    description?: string;
    icon: string;
    color: string;
    owner_email: string;
    fork_count: number;
    user_count: number;
    challengeCount: number;
    userStatus: string | null;
    units: {
        id: string;
        title: string;
        description?: string;
        color: string;
        lesson_count: number;
    }[];
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const getAuthHeader = () => {
    const token = authClient.getToken();
    return {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    };
};

const SORT_OPTIONS = [
    { value: 'newest', label: '最新发布', icon: Clock },
    { value: 'popular', label: '最受欢迎', icon: Users },
    { value: 'trending', label: '热门趋势', icon: TrendingUp },
];

interface MarketplaceProps {
    onUseCollection: (collectionId: string) => void;
    onPreviewCollection: (collectionId: string) => void;
}

export default function Marketplace({ onUseCollection, onPreviewCollection }: MarketplaceProps) {
    const [collections, setCollections] = useState<MarketplaceCollection[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState('newest');
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [using, setUsing] = useState<string | null>(null);

    // Preview modal state
    const [previewId, setPreviewId] = useState<string | null>(null);
    const [preview, setPreview] = useState<CollectionPreview | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);

    useEffect(() => {
        fetchMarketplace();
    }, [sortBy, page]);

    useEffect(() => {
        if (previewId) {
            fetchPreview(previewId);
        } else {
            setPreview(null);
        }
    }, [previewId]);

    const fetchMarketplace = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({
                sort: sortBy,
                page: page.toString(),
                limit: '12',
                ...(searchQuery && { search: searchQuery })
            });

            const res = await fetch(`${API_URL}/marketplace?${params}`, {
                headers: getAuthHeader()
            });
            const { data, pagination } = await res.json();
            setCollections(data || []);
            setTotalPages(pagination?.totalPages || 1);
        } catch (error) {
            console.error('Failed to fetch marketplace:', error);
        }
        setLoading(false);
    };

    const fetchPreview = async (collectionId: string) => {
        setPreviewLoading(true);
        try {
            const res = await fetch(`${API_URL}/marketplace/${collectionId}`, {
                headers: getAuthHeader()
            });
            const { data } = await res.json();
            setPreview(data);
        } catch (error) {
            console.error('Failed to fetch preview:', error);
        }
        setPreviewLoading(false);
    };

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        setPage(1);
        fetchMarketplace();
    };

    const handleUseCollection = async (collectionId: string) => {
        setUsing(collectionId);
        try {
            const res = await fetch(`${API_URL}/marketplace/${collectionId}/use`, {
                method: 'POST',
                headers: getAuthHeader()
            });

            if (res.ok) {
                setCollections(prev => prev.map(c =>
                    c.id === collectionId ? { ...c, userStatus: 'user', user_count: c.user_count + 1 } : c
                ));
                if (preview && preview.id === collectionId) {
                    setPreview({ ...preview, userStatus: 'user' });
                }
                onUseCollection(collectionId);
                setPreviewId(null);
            } else {
                const { error } = await res.json();
                alert(error || '添加失败');
            }
        } catch (error) {
            console.error('Failed to use collection:', error);
        }
        setUsing(null);
    };

    const getColorClass = (colorName: string) => {
        const colors: Record<string, string> = {
            blue: 'bg-blue-500',
            green: 'bg-green-500',
            purple: 'bg-purple-500',
            orange: 'bg-orange-500',
            pink: 'bg-pink-500',
            indigo: 'bg-indigo-500'
        };
        return colors[colorName] || colors.blue;
    };

    return (
        <div className="p-6 max-w-6xl mx-auto">
            {/* Header */}
            <div className="mb-8">
                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                    <Globe className="text-blue-500" />
                    题目市场
                </h1>
                <p className="text-gray-500 mt-1">发现和使用社区创建的优质题目集</p>
            </div>

            {/* Search and Filter Bar */}
            <div className="flex flex-col sm:flex-row gap-4 mb-6">
                <form onSubmit={handleSearch} className="flex-1 relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder="搜索题目集..."
                        className="w-full pl-11 pr-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 outline-none"
                    />
                </form>

                <div className="flex gap-2">
                    {SORT_OPTIONS.map(option => (
                        <button
                            key={option.value}
                            onClick={() => { setSortBy(option.value); setPage(1); }}
                            className={`px-4 py-2 rounded-xl font-medium flex items-center gap-2 transition-colors ${sortBy === option.value
                                ? 'bg-blue-500 text-white'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                        >
                            <option.icon size={16} />
                            <span className="hidden sm:inline">{option.label}</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Loading State */}
            {loading ? (
                <div className="flex items-center justify-center h-64">
                    <Loader2 className="animate-spin text-blue-500" size={32} />
                </div>
            ) : collections.length === 0 ? (
                <div className="text-center py-16 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
                    <BookOpen className="mx-auto text-gray-300 mb-4" size={48} />
                    <h3 className="text-lg font-bold text-gray-700 mb-2">暂无题目集</h3>
                    <p className="text-gray-500">还没有用户发布题目集到市场</p>
                </div>
            ) : (
                <>
                    {/* Collections Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {collections.map(collection => (
                            <div
                                key={collection.id}
                                className="bg-white rounded-2xl border-2 border-gray-200 hover:border-gray-300 hover:shadow-lg transition-all overflow-hidden cursor-pointer"
                                onClick={() => setPreviewId(collection.id)}
                            >
                                {/* Color header */}
                                <div className={`${getColorClass(collection.color)} h-2`} />

                                <div className="p-5">
                                    {/* Title */}
                                    <div className="flex items-start gap-3 mb-3">
                                        <span className="text-3xl">{collection.icon}</span>
                                        <div className="flex-1 min-w-0">
                                            <h3 className="font-bold text-gray-800 line-clamp-1">{collection.title}</h3>
                                            <p className="text-xs text-gray-400 mt-1">
                                                by {collection.owner_email}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Description */}
                                    {collection.description && (
                                        <p className="text-gray-500 text-sm line-clamp-2 mb-4">{collection.description}</p>
                                    )}

                                    {/* Stats */}
                                    <div className="flex items-center gap-4 text-xs text-gray-400 mb-4">
                                        <span className="flex items-center gap-1">
                                            <BookOpen size={12} /> {collection.unit_count} 单元
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <Users size={12} /> {collection.user_count} 用户
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <Copy size={12} /> {collection.fork_count} 复制
                                        </span>
                                    </div>

                                    {/* Status badge */}
                                    {collection.userStatus && (
                                        <div className="inline-flex items-center gap-1 text-xs text-green-600 bg-green-50 px-2 py-1 rounded-full">
                                            {collection.userStatus === 'owner' ? '我创建的' : '已加入'}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Pagination */}
                    {totalPages > 1 && (
                        <div className="flex justify-center gap-2 mt-8">
                            {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                                <button
                                    key={p}
                                    onClick={() => setPage(p)}
                                    className={`w-10 h-10 rounded-xl font-bold ${page === p ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                        }`}
                                >
                                    {p}
                                </button>
                            ))}
                        </div>
                    )}
                </>
            )}

            {/* Preview Modal */}
            {previewId && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setPreviewId(null)}>
                    <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[80vh] overflow-hidden" onClick={e => e.stopPropagation()}>
                        {previewLoading ? (
                            <div className="flex items-center justify-center h-64">
                                <Loader2 className="animate-spin text-blue-500" size={32} />
                            </div>
                        ) : preview ? (
                            <>
                                {/* Header */}
                                <div className={`${getColorClass(preview.color)} p-6 text-white relative`}>
                                    <button
                                        onClick={() => setPreviewId(null)}
                                        className="absolute top-4 right-4 p-1 hover:bg-white/20 rounded-lg"
                                    >
                                        <X size={20} />
                                    </button>
                                    <div className="flex items-center gap-4">
                                        <span className="text-5xl">{preview.icon}</span>
                                        <div>
                                            <h2 className="text-2xl font-bold">{preview.title}</h2>
                                            <p className="text-white/80 text-sm mt-1">by {preview.owner_email}</p>
                                        </div>
                                    </div>
                                </div>

                                {/* Content */}
                                <div className="p-6 overflow-y-auto max-h-[50vh]">
                                    {preview.description && (
                                        <p className="text-gray-600 mb-6">{preview.description}</p>
                                    )}

                                    {/* Stats */}
                                    <div className="flex gap-6 mb-6">
                                        <div className="text-center">
                                            <div className="text-2xl font-bold text-gray-800">{preview.units?.length || 0}</div>
                                            <div className="text-xs text-gray-500">单元</div>
                                        </div>
                                        <div className="text-center">
                                            <div className="text-2xl font-bold text-gray-800">{preview.challengeCount || 0}</div>
                                            <div className="text-xs text-gray-500">题目</div>
                                        </div>
                                        <div className="text-center">
                                            <div className="text-2xl font-bold text-gray-800">{preview.user_count || 0}</div>
                                            <div className="text-xs text-gray-500">用户</div>
                                        </div>
                                    </div>

                                    {/* Units List */}
                                    {preview.units && preview.units.length > 0 && (
                                        <div>
                                            <h3 className="font-bold text-gray-800 mb-3">课程内容</h3>
                                            <div className="space-y-2">
                                                {preview.units.map((unit, idx) => (
                                                    <div key={unit.id} className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
                                                        <div className={`w-8 h-8 ${getColorClass(unit.color)} rounded-lg flex items-center justify-center text-white font-bold text-sm`}>
                                                            {idx + 1}
                                                        </div>
                                                        <div className="flex-1">
                                                            <div className="font-medium text-gray-800">{unit.title}</div>
                                                            <div className="text-xs text-gray-500">{unit.lesson_count} 课程</div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Footer Actions */}
                                <div className="p-6 border-t border-gray-100 flex gap-3">
                                    <button
                                        onClick={() => setPreviewId(null)}
                                        className="flex-1 py-3 border-2 border-gray-200 rounded-xl font-bold text-gray-600 hover:bg-gray-50"
                                    >
                                        关闭
                                    </button>
                                    {preview.userStatus ? (
                                        <button
                                            onClick={() => {
                                                onPreviewCollection(preview.id);
                                                setPreviewId(null);
                                            }}
                                            className="flex-1 py-3 bg-green-500 text-white rounded-xl font-bold hover:bg-green-600 flex items-center justify-center gap-2"
                                        >
                                            {preview.userStatus === 'owner' ? '管理题目集' : '继续学习'}
                                            <ChevronRight size={18} />
                                        </button>
                                    ) : (
                                        <button
                                            onClick={() => handleUseCollection(preview.id)}
                                            disabled={using === preview.id}
                                            className="flex-1 py-3 bg-blue-500 text-white rounded-xl font-bold hover:bg-blue-600 disabled:opacity-50 flex items-center justify-center gap-2"
                                        >
                                            {using === preview.id ? (
                                                <Loader2 size={18} className="animate-spin" />
                                            ) : (
                                                <>
                                                    <Copy size={18} /> 使用此题目集
                                                </>
                                            )}
                                        </button>
                                    )}
                                </div>
                            </>
                        ) : (
                            <div className="p-6 text-center text-gray-500">加载失败</div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

