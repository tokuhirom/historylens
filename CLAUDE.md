# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

### Development Commands
```bash
npm run dev      # Start Vite development server
npm run build    # Build the extension for production (outputs to dist/)
npm run preview  # Preview the built extension
```

### Code Quality
```bash
npm run lint:check  # Biome lint + format check (no writes)
npm run lint        # Biome check with autofix
npm run typecheck   # TypeScript type check (tsc --noEmit)
npm run test:run    # Run Vitest once
npm run test:e2e    # Build, then run Playwright E2E tests with the extension loaded in Chromium
npm run check       # All of the above + build (same as CI)
```
Biome also runs on staged files via the Husky pre-commit hook (lint-staged).

## Architecture

This is a Chrome Extension (Manifest V3) that provides smart browsing history management with automatic categorization. The extension consists of three main components that communicate via Chrome's message passing:

### 1. Background Service Worker (`src/background.ts`)
- Manages all IndexedDB operations through the `db.ts` module
- Handles messages from content scripts to store activity data
- Implements recording suppression (5-second threshold) to prevent duplicate entries when opening links from the dashboard
- Opens the dashboard when the extension icon is clicked

### 2. Content Script (`src/content.ts`)
- Injected into supported websites to capture page data
- Categorizes the page using user-configurable URL patterns (`src/utils/categorization.ts`)
- Extracts title, URL, and body text (limited to 100k characters)
- Sends captured data to background script via Chrome runtime messages

### 3. Dashboard UI (`src/dashboard.tsx`)
- Preact-based single-page application for viewing collected activities
- Groups entries by date and type with week-based navigation
- Implements fuzzy search using Fuse.js
- Communicates with background script to fetch and manage data

### Data Flow
1. Content script detects activity on supported sites
2. Sends message to background script with activity data
3. Background script stores/updates data in IndexedDB
4. Dashboard queries background script for stored activities
5. Background script implements suppression logic to avoid recording dashboard-opened links

### Storage Schema
Uses IndexedDB with the following structure:
- Database: "HistoryLensDB"
- Object Store: "activity" (primary key: url)
- Indexes: "updatedAt", "category"
- Entry fields: url, title, category, bodyText, firstSeenAt, updatedAt

### URL Pattern Configuration
- Patterns (`{ pattern, category }`) are stored in `chrome.storage` and edited on the options page
- Defaults live in `src/config/default.ts`; always read/write the config through `src/config/storage.ts`
- Pages that match no pattern are stored with category `unknown` and cleaned up after 7 days
- Excluded sites (`src/config/excluded-sites.ts`: mail, banks, sign-in pages by default, editable on the options page) are never recorded at all

### Security
- The background script only accepts `log-activity` from its own content script in a top-level frame, and only for URLs on the sender's site (`src/utils/message-validation.ts`); control messages are accepted only from extension pages
- Credentials and one-time secrets in query strings are stripped by `normalizeUrl`

## Development Notes

- All data is stored locally in IndexedDB - no external API calls
- Confluence edit URLs are automatically normalized to view URLs
- The project uses TypeScript with strict mode enabled
- Tests use Vitest with happy-dom; the Chrome API mock lives in `src/test/setup.ts`
- E2E tests (`e2e/`) use Playwright: each test launches Chromium with `dist/` loaded as an extension, serves fake HTTPS sites from memory via `context.route` (no network), and reads IndexedDB through the service worker. Run `npx playwright install chromium` once; set `HISTORYLENS_E2E_CHROMIUM` to use another Chromium binary
- Build output goes to `dist/` directory which is gitignored

## Code Style Rules

- **All code comments must be in English** - This is a strict requirement for the repository
- **All console.log messages must be in English** - No Japanese text in debugging output
- Use descriptive English names for variables, functions, and types

## Pre-Commit Checks
- Run `npm run format` and `npm run check` before commit and check the command result.

## Git Workflow
- Don't commit to the main branch directly, create new branch for each modification
- Send pull request on GitHub after commit