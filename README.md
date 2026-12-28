# StudentAI — AI Life Assistant for Students

An AI-powered productivity workspace for students featuring a study dashboard, streaming AI study coach, smart flashcards with spaced repetition, auto-generated study schedules, and lecture note management.

All Gemini API requests run securely on the Express backend (`server.ts`) using `process.env.GEMINI_API_KEY` via the `@google/genai` Interactions API.

## Features

- **Study Dashboard (`/dashboard`)** — Overview of completed tasks, planned study hours, flashcard library size, pending deadlines, weekly activity chart, goal completion chart, quick task creation, and daily motivational quotes.
- **AI Study Coach (`/chat`)** — Streaming conversational tutor with file/image attachment support, grounding context selection from uploaded lecture notes, and one-click actions to turn chat responses into flashcards or study plan sessions.
- **Flashcards & Spaced Repetition (`/flashcards`)** — Interactive 3D flip cards, difficulty ratings (`easy`, `medium`, `hard`), deck shuffling, manual card creation, deletion, AI flashcard generation, and note summarization.
- **Study Plan (`/study-plan`)** — Visual daily timeline supporting study, review, and break blocks, manual session creation, and AI auto-scheduling from natural-language study goals.
- **Upload Lecture Notes (`/upload`)** — Drag-and-drop upload for text, Markdown, image, PDF, and DOCX files to build a summarized document library used for grounding AI Coach chats.
- **Student Profile & Settings** — Editable student name/email and data reset option inside the sidebar settings modal, persisted locally in browser storage.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, React Router (`HashRouter`), Tailwind CSS, Recharts, Lucide Icons
- **Backend:** Express 5, TypeScript (`tsx` in dev, `node server.ts` in production), `@google/genai` (`^2.4.0`), `dotenv`
- **Client Persistence:** Browser `localStorage` via `services/dbService.ts`

## Project Structure

```text
.
├── components/
│   └── Layout.tsx            # Sidebar navigation, mobile header, and settings modal
├── pages/
│   ├── LandingPage.tsx       # Public landing page
│   ├── LoginPage.tsx         # Sign-in page
│   ├── SignupPage.tsx        # Registration page
│   ├── Dashboard.tsx         # Stats, charts, upcoming tasks, daily motivation
│   ├── ChatPage.tsx          # Streaming AI Study Coach with document grounding
│   ├── FlashcardsPage.tsx    # 3D flashcards, manual entry, AI card generator
│   ├── StudyPlanPage.tsx     # Daily schedule timeline and AI auto-scheduler
│   └── UploadPage.tsx        # Note upload, summarization, and document library
├── services/
│   ├── dbService.ts          # localStorage persistence helpers
│   └── geminiService.ts      # Client wrapper calling /api/gemini/* endpoints
├── server.ts                 # Express server, Gemini API routes, Vite middleware
├── types.ts                  # Shared TypeScript interfaces
├── .env.example              # Environment variable template
├── metadata.json             # App metadata and capabilities
├── package.json              # Scripts and dependencies
└── vite.config.ts            # Vite configuration
```

## Server API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Health check endpoint returning `{ "status": "ok" }` |
| `POST` | `/api/gemini/chat/stream` | Streams AI Study Coach responses over Server-Sent Events (supports text history and image/PDF attachments) |
| `POST` | `/api/gemini/flashcards` | Generates structured JSON flashcards (`front`, `back`, `difficulty`) from a topic or notes |
| `POST` | `/api/gemini/summarize` | Summarizes study notes or uploaded image/PDF files into concise bullet points |
| `POST` | `/api/gemini/motivation` | Returns a short motivational quote for the dashboard |
| `POST` | `/api/gemini/study-plan` | Generates a structured daily study schedule (`title`, `startTime`, `endTime`, `type`) from study goals |

## Getting Started

### Prerequisites

- **Node.js** `>= 22` (for running `node server.ts` directly in production)
- A **Gemini API key**

### Local Development

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy `.env.example` to `.env.local` and set your Gemini API key:

   ```bash
   cp .env.example .env.local
   ```

   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   ```

3. **Start the development server**

   ```bash
   npm run dev
   ```

   The Express server starts on `http://localhost:3000` with Vite middleware enabled.

### Production Build

```bash
npm run build
npm start
```

- `npm run build` bundles the React frontend into `dist/`.
- `npm start` runs `node server.ts`, serving the built frontend and all `/api/gemini/*` endpoints from port `3000` (or `process.env.PORT`).

## Scripts

- `npm run dev` — Run the full-stack app in development (`tsx server.ts`)
- `npm run build` — Build the client bundle (`vite build`)
- `npm start` — Run the server (`node server.ts`)
- `npm run preview` — Preview the Vite build (`vite preview`)
