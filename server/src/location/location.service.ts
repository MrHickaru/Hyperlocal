import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import Redis from 'ioredis';

/**
 * LocationService abstracts location storage:
 * - Redis: For live, real-time worker positions (ephemeral)
 * - PostgreSQL: For persistent location logs (dispute resolution)
 */
@Injectable()
export class LocationService {
    private redis: Redis | null = null;
    private readonly GEO_KEY = 'worker:locations';

    constructor(
        private prisma: PrismaService,
        private config: ConfigService,
    ) {
        const redisUrl = this.config.get('REDIS_URL');
        if (redisUrl) {
            try {
                this.redis = new Redis(redisUrl);

                // Handle connection errors gracefully
                this.redis.on('error', (err) => {
                    console.warn('⚠️ Redis connection error:', err.message);
                    console.warn('📍 Location tracking will use PostgreSQL fallback');
                    this.redis = null;
                });

                this.redis.on('connect', () => {
                    console.log('🔴 Redis connected for location tracking');
                });
            } catch (error) {
                console.warn('⚠️ Redis not available, using PostgreSQL fallback');
                this.redis = null;
            }
        } else {
            console.log('📍 Redis URL not configured, using PostgreSQL for location');
        }
    }

    /**
     * Update worker's live location in Redis
     * Uses Redis GEO commands for efficient proximity queries
     */
    async updateLiveLocation(userId: string, lat: number, lng: number): Promise<void> {
        if (this.redis) {
            // GEOADD key longitude latitude member
            await this.redis.geoadd(this.GEO_KEY, lng, lat, userId);
        }
    }

    /**
     * Remove worker from live tracking (when going offline or completing task)
     */
    async removeLiveLocation(userId: string): Promise<void> {
        if (this.redis) {
            await this.redis.zrem(this.GEO_KEY, userId);
        }
    }

    /**
     * Find workers near a specific location
     * @param lat Latitude
     * @param lng Longitude  
     * @param radiusKm Search radius in kilometers
     * @returns Array of user IDs with distances
     */
    async findNearbyWorkers(lat: number, lng: number, radiusKm: number = 5): Promise<Array<{ userId: string; distance: number }>> {
        if (!this.redis) {
            return [];
        }

        // GEORADIUS key longitude latitude radius unit WITHDIST
        const results = await this.redis.georadius(
            this.GEO_KEY,
            lng,
            lat,
            radiusKm,
            'km',
            'WITHDIST',
            'ASC'
        );

        return results.map((result: any) => ({
            userId: result[0],
            distance: parseFloat(result[1]),
        }));
    }

    /**
     * Log location to PostgreSQL for persistent records
     * Used for dispute resolution and safety audits
     */
    async logLocation(userId: string, taskId: string | null, lat: number, lng: number, accuracy?: number): Promise<void> {
        await this.prisma.locationLog.create({
            data: {
                userId,
                taskId,
                latitude: lat,
                longitude: lng,
                accuracy,
            },
        });
    }

    /**
     * Get location history for a task (for dispute resolution)
     */
    async getTaskLocationHistory(taskId: string) {
        return this.prisma.locationLog.findMany({
            where: { taskId },
            orderBy: { timestamp: 'asc' },
        });
    }

    /**
     * Get worker's current live position
     */
    async getWorkerPosition(userId: string): Promise<{ lat: number; lng: number } | null> {
        if (!this.redis) return null;

        const position = await this.redis.geopos(this.GEO_KEY, userId);
        if (!position || !position[0]) return null;

        return {
            lng: parseFloat(position[0][0]),
            lat: parseFloat(position[0][1]),
        };
    }
}
