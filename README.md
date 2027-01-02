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

## AI Providers

Nova routes requests through a provider layer (`src/services/ai/`) with
implementations for **OpenAI, Anthropic, Gemini and OpenRouter**, plus
**Ollama** for fully local models. Provider API keys are entered inside the
app's Settings — they are not read from environment variables and must never
be committed to this repository. See `.env.example`.

## Architecture

```text
src/
  components/   33 React components (chat, voice orb, memory manager,
                privacy center, developer layout, cybersecurity tools, ...)
  context/      App-wide state (AppContext)
  services/
    ai/         Provider router, model registry and provider clients
    voice/      Speech-to-text, text-to-speech and wake-word providers
    audio/      Audio manager
    ...         Agent orchestration, tool registry/router, memory,
                deep research, image generation and vision services
  hooks/        React hooks
  i18n/         Internationalization
electron/       Electron main/preload plus native services (workspace,
                document, code search, web search, audio analysis, benchmark)
voice/          Python voice runtime (newline-delimited JSON over stdin/stdout)
prd/            Product requirement documents
```

The Electron main process bridges the React UI to native capabilities and
streams provider responses; the Python voice service runs as a local
subprocess for speech recognition and synthesis.

## Tech Stack

- React 19, TypeScript, Vite
- Electron and Electron Builder
- Python voice service (faster-whisper, Kokoro, SpeechRecognition, pyttsx3)

## Run Locally

```bash
git clone https://github.com/hardeep022/Nova-AI-chatgpt-alternative.git
cd Nova-AI-chatgpt-alternative
npm install
npm run dev
```

### Voice service (optional, for voice features)

Install the Python dependencies for the local voice runtime:

```bash
pip install -r voice/requirements.txt
```

If Nova cannot find your Python interpreter, set `NOVA_PYTHON` to its full
path (see `.env.example`).

## Build

```bash
npm run build
```

For the Windows desktop build:

```bash
npm run dist
```

> Note: AI features require configuring your own API keys for the providers you use. Never commit API keys to the repository.

---

## Author

Developed by **Hardeep**
