# HelpDesk Pro 

**A full-stack, multi-tenant customer support and ticket management platform** built to help teams organize customer requests, manage support tickets, collaborate efficiently, and monitor service-level agreements (SLAs).

HelpDesk Pro provides a centralized workspace where organizations can manage support tickets, assign tasks to team members, communicate through ticket messages, and track support activity through dashboard analytics.

## Features

- **Multi-Tenant Architecture:** Separate workspaces for different organizations.
- **Authentication:** JWT-based authentication and organization/customer registration.
- **Ticket Management:** Create, view, update, assign, filter, sort, and delete support tickets.
- **Ticket Priorities:** Organize tickets by priority and status.
- **Team Management:** View team members and manage invitations.
- **Dashboard Analytics:** Track ticket statistics and support activity.
- **Real-Time Communication:** Socket.IO integration for real-time functionality.
- **SLA Monitoring:** Priority-based SLA targets and breach alerts.
- **File Attachments:** Attach files to support tickets.
- **Audit Activity:** Track important actions within the platform.
- **Docker Support:** Run the application locally using Docker Compose.

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| React + Vite | Frontend |
| Node.js | Backend runtime |
| Express.js | REST API |
| MongoDB + Mongoose | Database and data modeling |
| Redis + BullMQ | Background job infrastructure |
| Socket.IO | Real-time communication |
| JWT | Authentication |
| Docker | Containerization |

## Project Structure

```text
Helpdesk-Pro/
├── client/              # React frontend
├── src/                 # Backend application
├── test/                # Tests
├── .github/workflows/   # GitHub Actions workflows
├── .env.example         # Example environment variables
├── Dockerfile
├── docker-compose.yml
├── package.json
└── README.md
```

## Getting Started

### Prerequisites

- Docker Desktop
- Git

For running without Docker:
- Node.js 20 or newer
- MongoDB

### 1. Clone the repository

```bash
git clone https://github.com/arnavchamoli27/Helpdesk-Pro.git
cd Helpdesk-Pro
```

### 2. Configure environment variables

Create your local environment file from the example:

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

Open `.env` and configure the required values. Set a secure `JWT_SECRET` and configure your MongoDB connection string.

Do not commit your `.env` file or share your credentials publicly.

### 3. Run with Docker Compose

```bash
docker compose up --build
```

Once the containers are running, open:

```text
http://localhost:5000
```

### 4. Run without Docker

Install the backend dependencies:

```bash
npm install
```

Start the backend:

```bash
node --env-file=.env src/server.js
```

In another terminal, start the frontend:

```bash
cd client
npm install
npm run dev
```

The Vite development server runs on port `5173`.

## API Overview

The backend exposes REST API endpoints under `/api`.

| Module | Functionality |
|---|---|
| Authentication | Registration, login and invitation acceptance |
| Tickets | Ticket creation, filtering, sorting and updates |
| Messages | Ticket-related communication |
| Team | Team information |
| Statistics | Dashboard statistics |
| Audit | Activity tracking |

## SLA Configuration

The application uses priority-based SLA targets:

| Priority | SLA Target |
|---|---:|
| Critical | 2 hours |
| High | 8 hours |
| Medium | 24 hours |
| Low | 72 hours |

## 🧪 Testing

Run the backend test suite using:

```bash
npm test
```

The API test requires `MONGO_URI` to point to a disposable test database. The test database is dropped after the test completes.

## Current Limitations

The following features are not included yet:

- Email verification
- Password reset
- AWS S3 file storage
- Pagination beyond 100 tickets
- AWS deployment configuration

## Future Improvements

- Implement email verification and password recovery.
- Add cloud-based file storage.
- Improve pagination and performance for larger datasets.
- Expand automated testing and security checks.
- Add further dashboard and reporting capabilities.

## Author

**Arnav Chamoli**

GitHub: [@arnavchamoli27](https://github.com/arnavchamoli27)

---

⭐ If you find this project interesting, feel free to explore the repository and its implementation.
