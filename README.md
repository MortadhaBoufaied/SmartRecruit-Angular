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

"Sidi Bou Saïd": olive, saffron and door blue, on paper. Pages are white sheets on a limestone background.

- Colors: door blue `#0b63c4` for every action (buttons, links, focus, active navigation, tabs), saffron `#d98e04` / sun `#f5b72a` for fit, progress and what is new, olive `#4a5a23` for growth and success, ink `#1e2416` for text, limestone `#f1f2ec` background. Key figures each carry their own colour (blue, saffron, olive, plum).
- Motif: the arch of a Sidi Bou Saïd door. The brand mark, company tiles and empty states are arches; the job board, sign-in, overview and 404 pages show the blue door illustration (`sr-door`).
- Type: Schibsted Grotesk for the interface; Source Serif 4 for document-like text (job descriptions, CV feedback, messages).
- Signature element: the hiring stage track (`sr-stage-track`), Applied → In review → Interview → Hired.
- Tokens and components live in `src/styles.scss`; shared pieces in `src/app/shared` (icons, status labels, stage track, door illustration, confirm dialog, wording helpers).
- UX helpers: in-app confirm dialogs for destructive actions, password show/hide with a strength meter, `/` focuses the job search, a sticky Apply bar on phones, a set-up checklist on the overview.
- Accessibility: visible focus ring, labels on every field, `prefers-reduced-motion` respected, layouts down to 320 px.

## Deployment

A push to `production-ready` builds the image, pushes it to Amazon ECR and publishes a release that the k3s cluster deploys (Helm, automatic rollback). The architecture and the runbook are in the backend repository: `docs/devops.md` and `docs/runbook.md`.
