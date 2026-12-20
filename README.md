# UniHub — Student University Platform

UniHub is a student community web app for organising university life. It includes a personalised dashboard, study groups, events, assignment tracking, discussion boards and shared resources.

## Stack
- React 18, Vite and React Router
- Node.js and Express
- MongoDB and Mongoose
- JWT authentication and bcrypt password hashing
- Google and Microsoft OAuth 2.0 (requires provider credentials)

## Local setup
1. Install Node.js 18 or later and MongoDB (local or Atlas).
2. Copy `server/.env.example` to `server/.env`.
3. Set `MONGO_URI` and a long random `JWT_SECRET`.
4. For local email/password login, the OAuth variables can remain blank.
5. Install dependencies: `npm run install:all`.
6. Start the app: `npm run dev`.
7. Open `http://localhost:5173`.

The Vite development server proxies `/api` requests to `http://localhost:5000`.

## Google sign-in setup
1. Create an OAuth 2.0 Web application in Google Cloud Console.
2. Add the authorised redirect URI: `http://localhost:5000/api/auth/google/callback`.
3. Put the client ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
4. For deployment, use the deployed API origin in `SERVER_PUBLIC_URL` and add its matching callback URI in Google Cloud.

## Microsoft sign-in setup
1. Register an application in Microsoft Entra admin center.
2. Add a Web redirect URI: `http://localhost:5000/api/auth/microsoft/callback`.
3. Create a client secret and set `MICROSOFT_CLIENT_ID` and `MICROSOFT_CLIENT_SECRET`.
4. For deployment, use the deployed API origin in `SERVER_PUBLIC_URL` and add its matching callback URI in Entra.

Never commit `server/.env` or provider secrets. Use environment variables in the deployment platform.

## Features
- Student registration and email/password login
- Google and Microsoft OAuth login when configured
- Personalised dashboard statistics and upcoming deadlines
- Create, browse, search, join and leave study groups
- Create university events and RSVP/cancel RSVP
- Assignment creation, status updates and deletion
- Discussion posts, replies, likes and search
- Shared resource library
- Editable student profile
- Notification dropdown for upcoming assignments and events
- Light/dark theme preference saved in the browser
- Responsive desktop, tablet and mobile layouts

## Build
Run `npm --prefix client run build` to create the production client bundle.
