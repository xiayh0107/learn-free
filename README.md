# LearnFree 🎓

[English](#english) | [中文](#中文)

---

## English

### 🌟 Introduction

**LearnFree** is an AI-powered open-source learning platform that helps users create, manage, and study personalized quiz collections. Whether you're a student preparing for exams or an educator creating course materials, LearnFree provides intelligent tools to enhance your learning experience.

🔗 **Live Demo**: [https://learnfree.xiayh17.top/](https://learnfree.xiayh17.top/)

### ✨ Features

- 🤖 **AI-Powered Content Generation** - Automatically generate quizzes using Google Gemini or OpenAI
- 📚 **Collection Management** - Create and organize learning collections with units and lessons
- 🎯 **Multiple Question Types** - Support for single choice, multiple choice, true/false, and fill-in-the-blank
- 📊 **Progress Tracking** - Track your learning progress and performance
- 🏪 **Marketplace** - Share and discover collections created by the community
- 🌓 **Modern UI** - Beautiful, responsive interface with dark mode support

### 🚀 Quick Start

#### Prerequisites

- Node.js 18+
- npm or yarn

#### Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/learnfree.git
cd learnfree

# Install dependencies
npm install

# Copy environment file and configure
cp .env.example .env
# Edit .env with your API keys

# Start development server
npm run dev:full
```

#### Environment Variables

Copy `.env.example` to `.env` and configure:

| Variable              | Description                       |
| --------------------- | --------------------------------- |
| `VITE_AI_PROVIDER`    | AI provider: `google` or `openai` |
| `VITE_GEMINI_API_KEY` | Google Gemini API key             |
| `VITE_OPENAI_API_KEY` | OpenAI API key (optional)         |
| `PORT`                | Server port (default: 5000)       |

### 🐳 Docker Deployment

```bash
# Build and run with Docker
docker build -t learnfree .
docker run -p 5000:5000 --env-file .env learnfree
```

### 📁 Project Structure

```
learnfree/
├── components/       # React components
├── hooks/           # Custom React hooks
├── server/          # Express.js backend
├── src/             # Frontend source files
├── utils/           # Utility functions
├── docker/          # Docker configuration
└── scripts/         # Build scripts
```

### 🛠️ Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS, Vite
- **Backend**: Express.js, Better-SQLite3
- **AI**: Google Gemini API, OpenAI API
- **Authentication**: JWT

### 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 中文

### 🌟 简介

**LearnFree** 是一个由 AI 驱动的开源学习平台，帮助用户创建、管理和学习个性化的题库。无论您是准备考试的学生还是创建课程材料的教育工作者，LearnFree 都能提供智能工具来增强您的学习体验。

🔗 **在线演示**: [https://learnfree.xiayh17.top/](https://learnfree.xiayh17.top/)

### ✨ 功能特点

- 🤖 **AI 驱动的内容生成** - 使用 Google Gemini 或 OpenAI 自动生成题目
- 📚 **题库管理** - 创建和组织包含单元和课程的学习集合
- 🎯 **多种题型** - 支持单选、多选、判断和填空题
- 📊 **进度跟踪** - 跟踪您的学习进度和表现
- 🏪 **题库市场** - 分享和发现社区创建的题库
- 🌓 **现代化界面** - 美观、响应式的界面，支持深色模式

### 🚀 快速开始

#### 前置要求

- Node.js 18+
- npm 或 yarn

#### 安装步骤

```bash
# 克隆仓库
git clone https://github.com/yourusername/learnfree.git
cd learnfree

# 安装依赖
npm install

# 复制环境配置文件
cp .env.example .env
# 编辑 .env 文件，填入您的 API 密钥

# 启动开发服务器
npm run dev:full
```

#### 环境变量

将 `.env.example` 复制为 `.env` 并配置：

| 变量                  | 说明                            |
| --------------------- | ------------------------------- |
| `VITE_AI_PROVIDER`    | AI 服务商：`google` 或 `openai` |
| `VITE_GEMINI_API_KEY` | Google Gemini API 密钥          |
| `VITE_OPENAI_API_KEY` | OpenAI API 密钥（可选）         |
| `PORT`                | 服务器端口（默认：5000）        |

### 🐳 Docker 部署

```bash
# 使用 Docker 构建并运行
docker build -t learnfree .
docker run -p 5000:5000 --env-file .env learnfree
```

### 📁 项目结构

```
learnfree/
├── components/       # React 组件
├── hooks/           # 自定义 React Hooks
├── server/          # Express.js 后端
├── src/             # 前端源文件
├── utils/           # 工具函数
├── docker/          # Docker 配置
└── scripts/         # 构建脚本
```

### 🛠️ 技术栈

- **前端**: React 19, TypeScript, Tailwind CSS, Vite
- **后端**: Express.js, Better-SQLite3
- **AI**: Google Gemini API, OpenAI API
- **认证**: JWT

### 🤝 贡献

欢迎贡献！请查看 [CONTRIBUTING.md](CONTRIBUTING.md) 了解详情。

### 📄 许可证

本项目采用 MIT 许可证 - 详见 [LICENSE](LICENSE) 文件。

---

Made with ❤️ by the LearnFree Community
