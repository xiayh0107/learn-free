import React from 'react';
import { ArrowLeft } from 'lucide-react';

interface Props {
  onBack: () => void;
}

export default function EthicsGuidelines({ onBack }: Props) {
  return (
    <div className="min-h-screen bg-white flex flex-col items-center p-6 font-sans">
      <div className="w-full max-w-2xl">
        <button
          onClick={onBack}
          className="mb-6 flex items-center gap-2 text-gray-500 hover:text-gray-800 font-bold transition-colors"
        >
          <ArrowLeft size={20} /> 返回
        </button>

        <h1 className="text-3xl font-extrabold text-gray-900 mb-6">社区行为准则</h1>

        <div className="prose prose-gray max-w-none text-gray-600 space-y-4">
          <p>Learn Free 致力于打造一个开放、包容、积极的学习社区。为了维护良好的学习氛围，请所有用户遵守以下准则：</p>

          <h3 className="text-xl font-bold text-gray-800">1. 尊重与包容</h3>
          <p>尊重每一位学习者，无论其背景、水平如何。禁止发表任何形式的歧视、辱骂或骚扰言论。我们鼓励建设性的讨论和互助。</p>

          <h3 className="text-xl font-bold text-gray-800">2. 诚信学习</h3>
          <p>诚实面对自己的学习进度。在练习和测试中，请独立思考，不抄袭、不作弊。真实的反馈才能帮助你真正掌握知识。</p>

          <h3 className="text-xl font-bold text-gray-800">3. 内容共建</h3>
          <p>我们鼓励用户分享高质量的学习资源。在创建或分享内容时，请确保不侵犯他人的知识产权，并尽量保证内容的准确性。</p>

          <h3 className="text-xl font-bold text-gray-800">4. 维护环境</h3>
          <p>请勿发布垃圾广告、恶意链接或无关内容。共同维护社区的整洁和专业性，让每位用户都能专注于学习和成长。</p>
        </div>
      </div>
    </div>
  );
}
