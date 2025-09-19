import React, { useState } from 'react';
import { Icon } from '../components/common/Icon';

export const FreeQAPage: React.FC = () => {
    const [content, setContent] = useState('');

    return (
        <div className="p-6 h-full flex flex-col space-y-6">
            <header className="flex flex-col gap-1">
                <h1 className="text-3xl font-bold text-gray-800 tracking-tight">自由问答</h1>
                <p className="text-gray-500 text-sm">用于记录与患者、家属或多学科团队的即时问答要点，支持任意格式的文本输入。</p>
            </header>
            <div className="flex-1">
                <div className="bg-white border border-gray-200 rounded-lg shadow-sm h-full flex flex-col">
                    <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
                        <h2 className="text-base font-semibold text-gray-800 flex items-center">
                            <Icon name="helpCircle" className="h-5 w-5 mr-2 text-brand-blue" />
                            问答内容
                        </h2>
                        <span className="text-xs text-gray-400">{content.length} 字</span>
                    </div>
                    <textarea
                        value={content}
                        onChange={(event) => setContent(event.target.value)}
                        placeholder="可记录任意问答内容、提醒或补充说明。支持 Markdown 格式。"
                        className="flex-1 p-4 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-blue/50 resize-none placeholder:text-gray-400"
                    />
                </div>
            </div>
        </div>
    );
};
