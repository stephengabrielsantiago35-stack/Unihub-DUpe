# UniHub â€” Student University Platform

UniHub is a student community web app for organising university life. It includes a personalised dashboard, study groups, events, assignment tracking, discussion boards and shared resources.

## Stack
- React 18, Vite and React Router
- Node.js and Express
- MongoDB and Mongoose
- JWT authentication and bcrypt password hashing
- Socket.IO authenticated meeting signaling and real time chat
- Browser WebRTC meetings for study groups, including camera, microphone and screen sharing
- Google and Microsoft OAuth 2.0 (requires provider credentials)

## Local setup
1. Install Node.js 18 or later and MongoDB (local or Atlas).
2. Copy `server/.env.example` to `server/.env`.
3. Set `MONGO_URI` and a long random `JWT_SECRET`.
4. For local email/password login, OAuth variables can remain blank.
5. Install dependencies: `npm run install:all`.
6. Start the app: `npm run dev`.
7. Open `http://localhost:5173`.

The Vite development server proxies `/api` and `/socket.io` requests to `http://localhost:5000`.

## Deploy the frontend to Cloudflare Pages
The client is a Vite static site and does not need Docker. Connect the repository in Cloudflare Pages with the `client` directory as the root, `npm run build` as the build command, and `dist` as the output directory. Pages provides an HTTPS `pages.dev` URL; a custom domain is optional. See [Cloudflare Pages build settings](https://developers.cloudflare.com/pages/configuration/build-configuration/) and [custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/).

In the Pages projectâ€™s build environment, set:
- `VITE_API_URL=https://<render-service>.onrender.com/api`
- `VITE_SOCKET_URL=https://<render-service>.onrender.com`

## Deploy the backend
The Express and Socket.IO server needs a long-running Node web service. Create a Render Web Service from this repository, set its root directory to `server`, build command to `npm ci`, and start command to `npm start`. Render supports native Node services and public WebSocket connections without a Dockerfile. See [Renderâ€™s Node/Express guide](https://render.com/docs/deploy-node-express-app) and [WebSocket guide](https://render.com/docs/websocket).

Set these backend environment variables in Render:
- `NODE_ENV=production`
- `MONGO_URI` â€” production MongoDB connection string
- `JWT_SECRET` â€” long random secret
- `CLIENT_URL` â€” the Cloudflare Pages origin, such as `https://unihub.pages.dev` (comma-separated origins are supported)
- `SERVER_PUBLIC_URL` â€” Renderâ€™s HTTPS service origin
- `MICROSOFT_CLIENT_ID` and `MICROSOFT_CLIENT_SECRET` â€” needed for Microsoft sign-in
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` â€” optional Google sign-in
- `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` â€” optional Cloudflare Realtime TURN credentials for restrictive networks; keep the API token in Render only
- `TURN_URL` and `TURN_SHARED_SECRET` â€” optional coturn relay for restrictive networks

Renderâ€™s free Web Services sleep after 15 minutes without inbound HTTP or WebSocket traffic and can take about a minute to wake. A paid always-on service is a better fit when meetings must start reliably on schedule. See [Renderâ€™s free service limits](https://render.com/docs/free).

After both services are created, update the Pages `VITE_API_URL` and `VITE_SOCKET_URL` values with the actual Render URL, and update Renderâ€™s `CLIENT_URL` and `SERVER_PUBLIC_URL` with the final public origins. Add the Microsoft production callback `https://<render-service>.onrender.com/api/auth/microsoft/callback` to the Microsoft app registration. Add the equivalent Google callback if enabled. Redeploy both services after changing environment values.

Never commit `.env` files or provider credentials. Set production values in the hosting dashboards.
- `SFU_APP_ID` and `SFU_APP_SECRET` � Cloudflare Realtime SFU credentials; keep the secret in Render only

## Study group meetings
Group owners can start an instant room from Study Groups. Scheduled sessions activate a room at their start time; joined members can enter from the group card. Sessions more than 30 minutes late are marked missed. Meeting camera and microphone media is published through Cloudflare Realtime SFU. Keep `SFU_APP_SECRET` on the backend; browsers receive only negotiated media session data.

Camera and microphone access requires HTTPS outside localhost. Browsers first use public STUN servers. For restrictive networks, configure Cloudflare Realtime TURN with `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` in the backend environment, or configure coturn in `use-auth-secret` mode with `TURN_URL` and `TURN_SHARED_SECRET`. TURN secrets stay on the server.

To try a call, create two UniHub accounts, have the first account create a study group, and join it with the second account. The owner starts a meeting and shares its URL; the second member opens the link while signed in. Allow camera and microphone permissions in both browsers. Chat, participant management and screen sharing are available in the meeting toolbar.

## Features
- Student registration and email/password login
- Google and Microsoft OAuth login when configured
- Personalised dashboard statistics and upcoming deadlines
- Create, browse, search, join and leave study groups
- Schedule, start, join and cancel group meetings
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

