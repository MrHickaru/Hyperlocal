# HyperLocal Gig Marketplace

A clean, barebones mobile marketplace for hyper-local real-world tasks built with **NestJS + Prisma + PostgreSQL** and **React Native (Expo)**.

## Core Features

- **Dual-role users**: Switch seamlessly between Customer and Worker modes
- **Nearby task feed**: Discover open tasks around your current GPS location
- **Atomic task claiming**: Race-condition safe task assignment via Prisma transactions
- **Dual-OTP handshake**: Start & completion OTP verification between customer and worker
- **Dark theme UI**: Clean, modern mobile interface

## Project Structure

```
hyperlocal-gig-app/
├── server/         # NestJS Backend API
│   ├── src/
│   │   ├── auth/       # Phone OTP + JWT authentication
│   │   ├── tasks/      # Task CRUD, nearby search, atomic claiming, OTP handshake
│   │   ├── prisma/     # PostgreSQL Prisma client
│   │   └── logger/     # Structured Pino logging
│   └── prisma/
│       └── schema.prisma
│
└── client/         # React Native (Expo) App
    ├── App.tsx         # Navigation structure
    └── src/
        ├── screens/    # Auth, MapFeed, CreateTask, TaskDetail, MyTasks, Profile
        ├── store/      # Zustand state management
        └── api/        # Axios API client
```

## Quick Start

### Backend

```bash
cd server
npm install
cp .env.example .env
# Set DATABASE_URL in .env
npx prisma generate
npx prisma migrate dev
npm run dev
```

Run tests:

```bash
cd server
npm test
```

### Mobile Client

```bash
cd client
npm install
npx expo start
```

Scan the QR code with Expo Go (dev OTP is `1234`).
