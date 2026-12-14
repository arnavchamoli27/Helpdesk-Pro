# HelpDesk Pro
Multi-tenant support ticketing: Express, MongoDB, Socket.io, Redis, BullMQ, Docker.

## Run
    cp .env.example .env    # set JWT_SECRET
    docker compose up --build
Open http://localhost:5000. Without Docker: `npm install && node --env-file=.env src/server.js`, and in another terminal `cd client && npm install && npm run dev` (port 5173).

## Push to GitHub
    git init && git add . && git commit -m "Initial commit"
    git branch -M main && git remote add origin <repo-url> && git push -u origin main

## Deploy (Render)
1. Create a MongoDB Atlas database and a Redis instance (eviction policy `noeviction`).
2. In Render choose New > Blueprint and select the repo.
3. Set MONGO_URI, REDIS_URL and APP_URL. SMTP_URL and MAIL_FROM enable email.

## API (under /api)
- POST auth/register-org, auth/register-customer, auth/login, auth/accept, invites
- GET/POST tickets (?status, priority, search, sort=due); PATCH/DELETE tickets/:id
- POST tickets/:id/messages
- GET team, stats, audit

## SLA hours
Critical 2, High 8, Medium 24, Low 72.

## Tests
`npm test` (the API test runs when MONGO_URI points to a throwaway database; it is dropped afterwards).

## Not included yet
Email verification, password reset, S3 storage, pagination past 100 tickets, AWS config.
