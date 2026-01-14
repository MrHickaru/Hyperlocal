# HyperLocal Gig Marketplace

A mobile marketplace for hyper-local real-world tasks.

## Project Structure

```
hyperlocal-gig-app/
├── server/         # NestJS Backend API
│   ├── src/
│   │   ├── auth/       # OTP + JWT authentication
│   │   ├── tasks/      # Task CRUD + atomic claiming
│   │   ├── location/   # Redis GEO + PostgreSQL logs
│   │   ├── payments/   # Razorpay Route mock
│   │   └── prisma/     # Database client
│   └── prisma/
│       └── schema.prisma
│
└── client/         # React Native (Expo) App
    ├── App.tsx         # Navigation structure
    └── src/
        ├── screens/    # All app screens
        ├── store/      # Zustand state management
        └── api/        # Axios API client
```

## Quick Start

### Backend

```bash
cd server
npm install
cp .env.example .env
# Edit .env with database credentials
npx prisma generate
npm run dev
```

### Frontend

```bash
cd client
npm install
npx expo start
```

Scan QR with Expo Go app to test on your device.

## Key Features

- **Dual-role users**: Switch between Customer and Worker modes
- **Atomic task assignment**: Race-condition safe claiming
- **OTP handshake**: Start/End verification for trust
- **Offline-first**: TanStack Query + AsyncStorage persistence
- **Dark theme UI**: Premium, modern design
