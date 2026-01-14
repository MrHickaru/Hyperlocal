# Environment Variables

Configuration for the HyperLocal Gig Marketplace server.

## Required Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@localhost:5432/hyperlocal` |
| `JWT_SECRET` | Secret for signing JWTs | `your-super-secret-key-change-in-prod` |

## Optional Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port |
| `NODE_ENV` | `development` | Environment (development/production) |
| `JWT_EXPIRES_IN` | `7d` | JWT token expiry |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection (location tracking) |
| `LOG_LEVEL` | `info` | Logging level (debug/info/warn/error) |

## Development-Only Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `MOCK_OTP_ENABLED` | `true` | Use mock OTP (always 1234) |
| `MOCK_OTP_CODE` | `1234` | The dev OTP code |

## Future Variables (Not Yet Implemented)

| Variable | Description |
|----------|-------------|
| `RAZORPAY_KEY_ID` | Razorpay API key |
| `RAZORPAY_KEY_SECRET` | Razorpay secret |
| `SMS_PROVIDER` | msg91/twilio/exotel |
| `SMS_API_KEY` | SMS provider API key |
| `FCM_SERVER_KEY` | Firebase push notifications |

## Example `.env` File

```env
# Database
DATABASE_URL="postgresql://postgres:password@localhost:5432/hyperlocal_gig?schema=public"

# Redis
REDIS_URL="redis://localhost:6379"

# JWT
JWT_SECRET="hyperlocal-dev-secret-change-in-production"
JWT_EXPIRES_IN="7d"

# App
PORT=3000
NODE_ENV="development"
LOG_LEVEL="info"

# Mock OTP (Development only)
MOCK_OTP_ENABLED="true"
MOCK_OTP_CODE="1234"
```

## Environment Separation

| Environment | `NODE_ENV` | Features |
|-------------|------------|----------|
| Development | `development` | Mock OTP, pretty logs, verbose errors |
| Production | `production` | Real OTP, JSON logs, sanitized errors |

**Never** deploy with `MOCK_OTP_ENABLED=true` in production!
