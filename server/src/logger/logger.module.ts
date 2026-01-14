import { Global, Module } from '@nestjs/common';
import { LoggerModule as PinoLoggerModule } from 'nestjs-pino';
import { randomUUID } from 'crypto';

@Global()
@Module({
    imports: [
        PinoLoggerModule.forRoot({
            pinoHttp: {
                // Generate request ID for correlation
                genReqId: (req) => req.headers['x-request-id'] || randomUUID(),

                // Custom log format
                customProps: (req) => ({
                    context: 'HTTP',
                    userId: (req as any).user?.id || 'anonymous',
                }),

                // Redact sensitive data
                redact: {
                    paths: ['req.headers.authorization', 'req.body.otp', 'req.body.password'],
                    censor: '[REDACTED]',
                },

                // Pretty print in development
                transport: process.env.NODE_ENV !== 'production'
                    ? { target: 'pino-pretty', options: { colorize: true } }
                    : undefined,

                // Log level based on environment
                level: process.env.LOG_LEVEL || 'info',

                // Custom serializers
                serializers: {
                    req: (req) => ({
                        id: req.id,
                        method: req.method,
                        url: req.url,
                        userId: req.raw?.user?.id,
                    }),
                    res: (res) => ({
                        statusCode: res.statusCode,
                    }),
                },
            },
        }),
    ],
    exports: [PinoLoggerModule],
})
export class LoggerModule { }
