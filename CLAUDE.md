# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development commands

- `npm install` — install dependencies. This repo uses `npm` (`package-lock.json` is committed).
- `npm run dev` — start the Vite dev server.
- `npm run build` — run `tsc -b` and then build the production bundle with Vite.
- `npx tsc -b` — run the TypeScript project-reference check without bundling.
- `npm run lint` — run ESLint across the repository.
- `npx eslint src/App.tsx` — lint a single file.
- `npm run preview` — preview the production build locally.
- Windows helper scripts: `start-dev.bat` starts the dev server; `start-dev-and-open.bat` starts it and opens the browser.

## Test status

- There is no test runner configured in `package.json`.
- There are no app test files under `src`.
- There is currently no single-test command to run until a test framework is added.

## Repository context

- `README.md` is still the stock React + TypeScript + Vite template. It does not describe the actual product behavior; use the source files below as the authoritative reference.
- No existing `CLAUDE.md`, `.cursorrules`, `.cursor/rules/*`, or `.github/copilot-instructions.md` were present when this file was created.

## Architecture

- This is a client-only React 19 + TypeScript + Vite app for turning SQL DDL into Chen-style E-R diagrams.
- `src/main.tsx` only mounts the app. `src/App.tsx` is the real entry point for product behavior: it owns the SQL editor, parse error display, layout controls, the React Flow canvas, drag handling, auto-layout regeneration, and PNG/SVG export.
- The main data pipeline is:
  1. `src/utils/sqlParser.ts` parses `CREATE TABLE` statements plus `ALTER TABLE ... ADD FOREIGN KEY` statements into structured `tables`, `relationships`, and parse errors. It also extracts PK/FK/NOT NULL/UNIQUE/AUTO_INCREMENT flags, defaults, and comments.
  2. `src/utils/erGenerator.ts` turns the parsed schema into React Flow nodes/edges. It supports `radial`, `hierarchical`, and `circular` layouts; hierarchical layout uses `@dagrejs/dagre`.
  3. `src/components/ERNodes.tsx` renders the Chen notation shapes: entities as rectangles, attributes as ellipses, and relationships as diamonds.
  4. `src/components/GeometryStraightEdge.tsx` and `src/utils/geometry.ts` compute shape-boundary intersections so edges connect to the boundary of each shape instead of drawing center-to-center lines.
- Layout behavior is stateful, not just one-time generation: `src/App.tsx` tracks attribute offsets relative to their parent entity so attributes move with dragged entities, and it recomputes relationship-diamond positions when connected entities move.
- Export is handled in `src/App.tsx` using `html-to-image` to serialize the React Flow canvas and `file-saver` to download PNG/SVG files.
- `src/components/TableNode.tsx` defines a table-style node renderer, but it is currently unused by `src/App.tsx`; the live UI uses the Chen-style node components from `src/components/ERNodes.tsx`.
- Styling is mostly inline inside `src/App.tsx` and `src/components/ERNodes.tsx`. `src/index.css` only provides the global reset/full-viewport shell, and `src/App.css` is intentionally minimal.

## Current validation baseline

- `npm run build` currently fails because of existing TypeScript issues, mainly around React Flow typings and `NodeChange` handling in `src/App.tsx`, plus node-data typing in `src/components/ERNodes.tsx`, `src/components/TableNode.tsx`, and `src/utils/erGenerator.ts`.
- `npm run lint` currently fails because of existing issues in `src/App.tsx` (hook dependency / preserve-manual-memoization), `src/components/GeometryStraightEdge.tsx` (`any` usage), and `src/utils/sqlParser.ts` (unnecessary escape characters).
