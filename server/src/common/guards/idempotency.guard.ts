import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/**
 * IdempotencyGuard - Prevents duplicate request processing.
 * 
 * How it works:
 * 1. Client sends an `Idempotency-Key` header with a unique UUID.
 * 2. Guard checks if the key exists in Redis.
 * 3. If key exists: Return cached response (HTTP 200).
 * 4. If key doesn't exist: Allow request to proceed.
 * 5. After request completes: Cache the response for 24 hours.
 * 
 * This protects against:
 * - Double-clicks
 * - Network retries
 * - Browser re-submits
 */
@Injectable()
export class IdempotencyGuard implements CanActivate {
    private readonly logger = new Logger(IdempotencyGuard.name);
    private redis: Redis | null = null;
    private readonly KEY_PREFIX = 'idempotency:';
    private readonly TTL_SECONDS = 86400; // 24 hours

    constructor(private config: ConfigService) {
        const redisUrl = this.config.get('REDIS_URL');
        if (redisUrl) {
            try {
                this.redis = new Redis(redisUrl);
                this.redis.on('error', (err) => {
                    this.logger.warn(`Redis error: ${err.message}. Idempotency check disabled.`);
                });
            } catch (e) {
                this.logger.warn('Redis not available. Idempotency check disabled.');
            }
        }
    }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest();
        const response = context.switchToHttp().getResponse();

        const idempotencyKey = request.headers['idempotency-key'];

        // If no key provided, allow the request (no idempotency protection)
        if (!idempotencyKey) {
            return true;
        }

        // If Redis is not available, allow the request
        if (!this.redis) {
            this.logger.warn('Redis unavailable, skipping idempotency check.');
            return true;
        }

        const cacheKey = `${this.KEY_PREFIX}${idempotencyKey}`;

        try {
            // Check if we've seen this key before
            const cached = await this.redis.get(cacheKey);

            if (cached) {
                // We've processed this request before, return the cached response
                this.logger.log(`Idempotency hit for key: ${idempotencyKey}`);
                const cachedResponse = JSON.parse(cached);

                // Inject the cached response directly
                response.status(cachedResponse.statusCode || 200).json(cachedResponse.body);
                return false; // Prevents the controller from running
            }

            // Mark this key as "in-progress" to prevent race conditions
            // Use SETNX (set if not exists) with a short TTL
            const acquired = await this.redis.set(cacheKey, JSON.stringify({ status: 'processing' }), 'EX', 60, 'NX');

            if (!acquired) {
                // Another request with this key is already being processed
                throw new HttpException('Request already in progress', HttpStatus.CONFLICT);
            }

            // Attach metadata to the request so we can cache the response later
            request['_idempotencyKey'] = cacheKey;

            return true;
        } catch (error) {
            if (error instanceof HttpException) {
                throw error;
            }
            this.logger.error(`Idempotency check error: ${error.message}`);
            return true; // Fail open - allow the request if Redis has issues
        }
    }

    /**
     * Call this after a successful response to cache the result.
     * This should be called from an Interceptor or manually in the controller.
     */
    async cacheResponse(key: string, statusCode: number, body: any): Promise<void> {
        if (!this.redis) return;

        try {
            await this.redis.set(key, JSON.stringify({ statusCode, body }), 'EX', this.TTL_SECONDS);
            this.logger.log(`Cached response for idempotency key: ${key}`);
        } catch (error) {
            this.logger.error(`Failed to cache idempotency response: ${error.message}`);
        }
    }
}
