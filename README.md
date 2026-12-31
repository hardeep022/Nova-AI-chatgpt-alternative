# Nova AI

Nova is an AI desktop assistant built with React, TypeScript, Vite and Electron. It combines chat with voice, vision and screen-sharing task guidance in one application.

## Features

- AI chat interface with markdown and code rendering
- Voice interaction with a Python voice service (`voice/voice_service.py`)
- Vision and screen-sharing guidance
- Image generation, data analysis and research report tools
- Memory manager, custom assistant builder and privacy center
- Developer tools including a file explorer, Git panel, integrated terminal and diff viewer
- Cybersecurity tools panel
- Windows desktop packaging with Electron Builder (installer and portable builds)

## Tech Stack

- React 19, TypeScript, Vite
- Electron and Electron Builder
- Python voice service

## Run Locally

```bash
git clone https://github.com/hardeep022/Nova-AI-chatgpt-alternative.git
cd Nova-AI-chatgpt-alternative
npm install
npm run dev
```

## Build

```bash
npm run build
```

For the Windows desktop build:

```bash
npm run dist
```

> Note: AI features require configuring your own API keys for the providers you use. Never commit API keys to the repository.
