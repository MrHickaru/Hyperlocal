# HyperLocal Gig Marketplace

## Quick Start

### Prerequisites
- Node.js v18+
- PostgreSQL 14+ (with PostGIS extension)
- Redis (optional, for live tracking)

### Setup

1. **Install dependencies**
   ```bash
   cd server
   npm install
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env
   # Edit .env with your database credentials
   ```

3. **Setup database**
   ```bash
   npm run prisma:generate
   npm run prisma:migrate
   ```

4. **Run development server**
   ```bash
   npm run dev
   ```

Server will start at `http://localhost:3000`

## API Endpoints

### Auth
- `POST /auth/request-otp` - Request OTP for phone number
- `POST /auth/verify-otp` - Verify OTP and get JWT token

### Tasks
- `POST /tasks` - Create a new task
- `GET /tasks/nearby?lat=&lng=&radius=` - Find nearby tasks
- `GET /tasks/:id` - Get task details
- `POST /tasks/:id/claim` - Claim a task (atomic)
- `POST /tasks/:id/start` - Start task with OTP
- `POST /tasks/:id/complete` - Complete task with OTP

## Architecture

```
server/
├── src/
│   ├── auth/          # Authentication (OTP, JWT)
│   ├── tasks/         # Task CRUD & lifecycle
│   ├── location/      # Redis GEO + DB logging
│   ├── payments/      # Razorpay Route mock
│   └── prisma/        # Database client
└── prisma/
    └── schema.prisma  # Data model
```
