# 🚀 ICT Club Hub (Naggalama)

![Banner](https://capsule-render.vercel.app/api?type=waving&color=gradient&customColorList=EC4899,8B5CF6,6366f1&height=250&section=header&text=ICT%20Club%20Hub&fontSize=80&fontColor=ffffff&desc=Connect.%20Code.%20Create.&descSize=20&fontAlignY=40)

<div align="center">

[![React](https://img.shields.io/badge/React-18.2-blue?logo=react&style=for-the-badge)](https://reactjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue?logo=typescript&style=for-the-badge)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.0-38bdf8?logo=tailwindcss&style=for-the-badge)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Backend-3ecf8e?logo=supabase&style=for-the-badge)](https://supabase.com/)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20AI-F38020?logo=cloudflare&style=for-the-badge)](https://developers.cloudflare.com/workers-ai/)
[![Gemini AI](https://img.shields.io/badge/Gemini-AI-8E75B2?logo=googlebard&style=for-the-badge)](https://deepmind.google/technologies/gemini/)

</div>

---

## 📖 Overview

**ICT Club Hub** is a next-generation "Operating System" designed specifically for high school ICT clubs. It centralizes club management, gamified learning, and AI-powered mentorship into a single, sleek platform.

Built with **React, TypeScript, and Supabase**, the hub empowers students to learn programming through structured roadmaps, real-time collaboration, and hands-on coding challenges.

---

## ✨ Core Features

### 🤖 AI-Powered Mentorship (Workers AI & Gemini)
The platform integrates advanced AI (primarily Gemma 4 on Cloudflare Workers AI, with Gemini fallbacks) to provide 24/7 guidance:
*   **AI Tutor:** A context-aware assistant (Gemma 4 on Workers AI) that answers coding questions and provides club information.
*   **Smart Roadmaps:** Generates personalized learning paths (Beginner to Advanced) for any tech topic.
*   **Milestone Quizzes:** Dynamically generates quizzes to test knowledge after completing roadmap milestones.
*   **AI Challenge Generator:** Patrons can describe concepts, and the AI crafts creative, scenario-based coding challenges tailored to different skill levels.
*   **Instant Code Feedback:** AI analyzes challenge submissions to provide constructive reviews and 5-star ratings.

### 💻 Advanced Python IDE (Code Playground)
A robust coding environment running directly in the browser using **Pyodide**.
*   **Zero Setup:** Run Python code instantly without installing anything.
*   **AI Hints:** Get smart suggestions for your code. The AI can even **apply suggested edits** directly to your script with one click.
*   **Cloud Persistence:** Save and manage your scripts in the cloud.
*   **Showcase Integration:** Publish your best scripts to the community showcase.

### 📅 Club Management & Collaboration
*   **Kanban Projects:** Manage club projects with a Trello-style board, task assignments, and progress tracking.
*   **Real-time Chat:** Communicate with club members in public rooms or private threads, with support for file and code sharing.
*   **Digital Attendance:** Track and visualize club attendance with automated charts and logs.
*   **Resources Hub:** Centralized storage for learning materials, documentation, and useful links.

### 🏆 Gamification & Growth
*   **Leaderboard:** Climb the ranks by earning badges through coding challenges and contributions.
*   **Club Showcase:** A social feed for members to share projects, get likes, and inspire others.
*   **Role-Based Access:** Distinct features for **Members** (Learners) and **Patrons** (Admins/Teachers).

---

## 🛠️ Getting Started

### 1. Prerequisites
*   Node.js (v18 or higher recommended)
*   A Supabase project for the backend.
*   A Cloudflare account with access to the `club-hub` Worker (only to deploy).

No AI keys are needed locally: the dev server sends `/api` calls (AI tutor, Gemini) to the deployed Worker, which holds them.

### 2. Installation
```bash
# Clone the repository
git clone https://github.com/your-username/ict-club-hub.git

# Install dependencies
npm install
```

### 3. Configuration
Create a `.env` file in the root directory:
```env
VITE_VAPID_PUBLIC_KEY=your_web_push_public_key
# Optional: services/supabaseClient.ts has the project's values built in.
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
# Optional: without it, the app picks the newest Gemini Flash model.
VITE_GEMINI_MODEL=gemini-2.5-flash
```
Every `VITE_` value is built into the public JavaScript, so never put an API key here.

### 4. Database Setup
The complete database schema including RLS policies can be found in `db_schema.sql`. Run these commands in your Supabase SQL Editor to set up the required tables and storage buckets.

### 5. Run Development Server
```bash
npm run dev
```

---

## 🏗️ Tech Stack
*   **Frontend:** React 18, Vite, Tailwind CSS, Lucide Icons, Headless UI.
*   **Backend:** Supabase (Auth, Postgres, Real-time, Storage).
*   **AI:** Cloudflare Workers AI (Gemma 4 26B-A4B), Google Gemini API (Flash), both called through the Worker.
*   **Runtime:** Pyodide (for in-browser Python execution).
*   **Deployment:** Cloudflare Workers with static assets (see [Deploying to Cloudflare](#-deploying-to-cloudflare)).

---

## ☁️ Deploying to Cloudflare

The live site, `clubhub.hakimkavuma.space`, is the `club-hub` Cloudflare Worker, configured in `wrangler.jsonc`:

*   **Static files:** the Vite build in `dist/`. App routes such as `/reset-password` fall back to `index.html`.
*   **`/api/*`:** `worker/index.ts`, the only server code. It keeps AI keys out of the page, where they get read and revoked. Every call needs a signed-in Supabase user.
    *   `POST /api/ai/chat`: AI tutor, grading, hints and duels, on Workers AI (`@cf/google/gemma-4-26b-a4b-it`). No key needed.
    *   `/api/gemini/*`: roadmaps, summaries, challenges and quizzes, forwarded to Gemini (Flash models only) with the `GEMINI_API_KEY` secret.
*   **Custom domain:** `hakimkavuma.space` is on Cloudflare DNS, so `wrangler deploy` attaches the domain and manages its DNS record.

Keep this domain: password reset links, the emails sent by `supabase/functions` and the native app all use `https://clubhub.hakimkavuma.space`.

### Deploy
Deploy from a clean checkout of `main` with your `.env` in place. The build needs extra memory:
```powershell
npx wrangler login
$env:NODE_OPTIONS="--max-old-space-size=8192"; npm run build
npx wrangler deploy
```
Pushing to GitHub does not deploy.

### Secrets
Set once per Worker; they never reach the page:
```powershell
npx wrangler secret put GEMINI_API_KEY --name club-hub   # Google AI Studio key
```
`SUPABASE_URL` and `SUPABASE_ANON_KEY` are plain variables in `wrangler.jsonc` (public values, used to check the caller's session). The Supabase function secrets (`RESEND_*`, `VAPID_*`, `SUPABASE_*`) stay in Supabase.

### Limits and logs
*   Workers AI includes a daily free allowance; past it, the Free plan stops answering until the next day, and Workers Paid ($5/month) bills the extra.
*   Worker logs are kept (`observability` in `wrangler.jsonc`): **Workers & Pages → club-hub → Logs** shows AI and Gemini errors. `npx wrangler tail club-hub` streams them live.

---

## 🤝 Help & Support

If you encounter issues during setup (e.g., missing database columns), please refer to the `db_schema.sql` file for the most up-to-date table definitions. 

For feature requests or bug reports, please contact the **ICT Club Naggalama Team**.

---

<div align="center">
  <p>Made with ❤️ by Hakim</p>
  <p>© 2026 ICT Club Hub</p>
</div>
