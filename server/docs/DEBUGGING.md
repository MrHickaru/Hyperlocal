# Debugging Guide

How to trace issues in the HyperLocal Gig Marketplace.

## Log Structure

All logs are structured JSON with pino. Key fields:

```json
{
  "level": "info|warn|error",
  "time": 1736000000000,
  "context": "TasksService",
  "action": "CLAIM_TASK",
  "taskId": "abc123",
  "userId": "user456",
  "result": "SUCCESS|NOT_FOUND|RACE_CONDITION|...",
  "msg": "Human readable description"
}
```

## Common Actions

| Action | Service | Description |
|--------|---------|-------------|
| `REQUEST_OTP` | AuthService | User requested OTP |
| `VERIFY_OTP` | AuthService | OTP verification attempt |
| `CREATE_USER` | AuthService | New user created |
| `CREATE_TASK` | TasksService | Task posted |
| `CLAIM_TASK` | TasksService | Worker claiming task |
| `START_TASK` | TasksService | Task started (OTP verified) |
| `COMPLETE_TASK` | TasksService | Task completed (OTP verified) |

## Debugging Scenarios

### "Task claim failed"
1. Search logs for: `action: "CLAIM_TASK"` + `taskId`
2. Check `result` field:
   - `NOT_FOUND`: Task doesn't exist
   - `UNAVAILABLE`: Already claimed
   - `SELF_CLAIM`: User tried to claim own task
   - `RACE_CONDITION`: Lost to another worker

### "OTP not working"
1. Search logs for: `action: "START_TASK"` or `action: "COMPLETE_TASK"`
2. Check `result` field:
   - `INVALID_OTP`: Wrong code entered
   - `WRONG_STATUS`: Task not in correct state
   - `WRONG_WORKER`: Different worker assigned

### "User can't see tasks"
1. Check user's location (lat/lng in request)
2. Verify tasks exist with `status: OPEN` in that radius
3. Check `expiresAt` hasn't passed

## Viewing Logs

### Development (Pretty Print)
```bash
npm run dev
# Logs appear colorized in terminal
```

### Production (JSON)
```bash
npm run start:prod | pino-pretty
# Or pipe to your log aggregator
```

## Request Tracing

Every request gets an `x-request-id` header. Use this to correlate all logs for a single user action:

```bash
grep "abc-123-request-id" logs.json
```
