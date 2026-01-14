import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';

/**
 * Middleware to generate and attach a unique request ID for tracing.
 * If client sends x-request-id, we use that; otherwise generate one.
 */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
    use(req: Request, res: Response, next: NextFunction) {
        const requestId = (req.headers['x-request-id'] as string) || randomUUID();

        // Attach to request for logging
        (req as any).requestId = requestId;

        // Send back in response for client-side correlation
        res.setHeader('x-request-id', requestId);

        next();
    }
}
