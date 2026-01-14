# HyperLocal Gig Marketplace - Data Model

This document provides a clear overview of the core data model.

## Entity Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ TASK : "creates (creator)"
    USER ||--o{ TASK : "works (worker)"
    USER ||--o| KYC : has
    USER ||--o| WALLET : has
    TASK ||--o| PAYMENT_INTENT : has
    WALLET ||--o{ WALLET_TRANSACTION : contains

    USER {
        string id PK
        string phone UK
        enum role "CUSTOMER|WORKER|BOTH"
        enum kycTier "NONE|PHONE_ONLY|FULL"
        float customerRating
        float workerRating
        string deviceId
    }

    TASK {
        string id PK
        string title
        string description
        float price
        float pickupLat
        float pickupLng
        float dropLat
        float dropLng
        enum status "OPEN|ASSIGNED|IN_PROGRESS|COMPLETED|..."
        string otpStart "4-digit code"
        string otpEnd "4-digit code"
        string lockToken "Race condition prevention"
        datetime expiresAt
        string creatorId FK
        string workerId FK
    }

    KYC {
        string id PK
        string userId FK_UK
        enum status "PENDING|VERIFIED|REJECTED"
        string aadhaarHash "Never raw number"
        bool panVerified
        bool livenessPass
    }

    WALLET {
        string id PK
        string userId FK_UK
        float balance
        float blockedBalance
    }

    PAYMENT_INTENT {
        string id PK
        string taskId FK_UK
        float amount
        enum status "CREATED|AUTHORIZED|CAPTURED|..."
        string razorpayOrderId
    }
```

## Key Design Decisions

### 1. **OTP Handshake**
- `otpStart`: Shown to customer, entered by worker to START task
- `otpEnd`: Shown to customer, entered by worker to COMPLETE task
- **Security**: OTPs are NEVER returned in API responses to workers

### 2. **Race Condition Prevention**
- `lockToken` + `lockedAt` used for optimistic locking during claim
- Prevents two workers from claiming the same task simultaneously

### 3. **KYC Tiers**
| Tier | Access Level |
|------|--------------|
| NONE | Very limited |
| PHONE_ONLY | Tasks up to ₹500 |
| FULL | Full access |

### 4. **Wallet System**
- `balance`: Available funds
- `blockedBalance`: Funds held during active tasks
- Release on completion, refund on cancellation
