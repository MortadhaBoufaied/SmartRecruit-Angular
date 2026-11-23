# SmartRecruit frontend

Angular 18 frontend for SmartRecruit. Every call goes through the Spring API Gateway (`/api` is proxied to `http://localhost:8080` in development).

## Run

```bash
npm install
npm start            # http://localhost:4200
```

If the project path contains an apostrophe (for example a OneDrive folder named "l'Enseignement"), npm scripts fail on Windows. Run the CLI directly instead: `node node_modules/@angular/cli/bin/ng.js serve --proxy-config src/proxy.conf.json`, or use `start-frontend.bat` in the parent folder.

Production build: `ng build --configuration production` (output in `dist/smartrecruit/browser`). The Docker image serves it with Nginx; set `API_GATEWAY_HOST` to the gateway host and port (default `api-gateway:8080`).

## Screens

| Route | Who | Purpose |
|---|---|---|
| `/jobs`, `/jobs/:id` | everyone | Public job board, job page and application |
| `/login` | visitors | Sign in, candidate sign-up, recruiter sign-up with proof of employment |
| `/dashboard` | candidates, recruiters | Overview: next interview, applications, CV matches / review queue |
| `/applications` | candidates | Each application with its hiring stage |
| `/cvs` | candidates | CV upload, CV check (fit score), matching jobs |
| `/recruiter` | recruiters | Jobs, pipeline by stage, candidate panel with interview booking, company profile |
| `/interviews` | candidates, recruiters | Upcoming and past interviews, reschedule requests |
| `/analytics` | recruiters | Funnel, applications per role, PDF report |
| `/admin` | administrators | Recruiter requests, users, companies, job moderation |
| `/subscriptions` | everyone signed in | Plan & billing; plan management for administrators |
| `/notifications`, `/profile` | everyone signed in | Inbox and contact details |

## Design system

"Olive and saffron, on paper": pages are white sheets on a limestone background.

- Colors: olive `#4a5a23` for actions, ink `#1e2416` for text, leaf `#e6ebd5` for soft fills, limestone `#f1f2ec` background, saffron `#d98e04` only for fit and progress.
- Type: Schibsted Grotesk for the interface; Source Serif 4 for document-like text (job descriptions, CV feedback, messages).
- Signature element: the hiring stage track (`sr-stage-track`), Applied → In review → Interview → Hired.
- Tokens and components live in `src/styles.scss`; shared pieces in `src/app/shared` (icons, status labels, stage track, wording helpers).
- Accessibility: visible focus ring, labels on every field, `prefers-reduced-motion` respected, layouts down to 320 px.
