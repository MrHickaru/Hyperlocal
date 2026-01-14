# Cost Model

Understanding the cost per user action at scale.

## Current Cost Profile (Local Development)

| Service | Cost | Notes |
|---------|------|-------|
| PostgreSQL | ₹0 | Local Docker |
| Redis | ₹0 | Local Docker |
| Google Maps SDK | ₹0 | Free tier |
| SMS/OTP | ₹0 | Mock (dev mode) |

## Production Cost Estimates

### Database (PostgreSQL)
- **Provider**: Supabase / AWS RDS / Neon
- **Cost**: ~₹500-2000/month for starter tier
- **Per user**: Negligible

### Redis (Caching/Sessions)
- **Provider**: Upstash / Redis Cloud
- **Cost**: Free tier up to 10k requests/day
- **At scale**: ~₹300-800/month

### Google Maps SDK
- **Free tier**: 28,000 map loads/month
- **Per 1000 over limit**: ~₹600
- **Risk**: Medium (map-heavy app)

### SMS/OTP ⚠️ HIGH RISK
| Provider | Cost per SMS |
|----------|--------------|
| MSG91 | ₹0.12-0.18 |
| Twilio | ₹0.35-0.50 |
| Exotel | ₹0.15-0.20 |

**Mitigation**:
- Daily SMS cap per phone (5/day)
- OTP attempt rate limiting
- Consider WhatsApp OTP (cheaper)

### Push Notifications
- **Firebase Cloud Messaging**: FREE
- **OneSignal**: Free tier generous

### File Storage (Future)
- **Cloudinary**: Free tier 25GB
- **AWS S3**: ~₹0.10/GB/month

## Per Active User Cost (Estimate)

Assuming 1000 Monthly Active Users:

| Component | Monthly Cost | Per MAU |
|-----------|--------------|---------|
| Database | ₹1000 | ₹1 |
| Redis | ₹300 | ₹0.30 |
| Maps | ₹0 (free tier) | ₹0 |
| SMS (2 OTPs/user/month) | ₹300 | ₹0.30 |
| **Total** | ₹1600 | **₹1.60** |

## Rate Limiting (Implemented)

To protect against cost attacks:

- [ ] OTP requests: Max 5/phone/day
- [ ] Task creation: Max 10/user/day
- [ ] API calls: Max 100/user/minute

## Monitoring Recommendations

1. Set up **billing alerts** on all cloud services
2. Track **SMS usage** daily during beta
3. Monitor **Maps API** quota usage
4. Log `costCategory` in expensive operations
