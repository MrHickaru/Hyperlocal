import { AuthService } from './auth.service';
import * as jwt from 'jsonwebtoken';

describe('AuthService', () => {
    let service: AuthService;
    let prisma: any;
    let config: any;
    let logger: any;

    beforeEach(() => {
        prisma = {
            user: {
                findUnique: jest.fn(),
                create: jest.fn(),
            },
        };
        config = {
            get: jest.fn().mockReturnValue('test-secret'),
        };
        logger = {
            info: jest.fn(),
            warn: jest.fn(),
            error: jest.fn(),
        };

        service = new AuthService(prisma, config, logger);
    });

    it('requestOtp returns success', async () => {
        const res = await service.requestOtp('+919876543210');
        expect(res).toEqual({ success: true, message: 'OTP sent' });
    });

    it('verifyOtp rejects invalid OTP', async () => {
        const res = await service.verifyOtp('+919876543210', '0000');
        expect(res).toEqual({ success: false, message: 'Invalid OTP' });
        expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('verifyOtp authenticates existing user and returns valid JWT', async () => {
        const existingUser = { id: 'u1', phone: '+919876543210', role: 'BOTH', kycTier: 'BASIC' };
        prisma.user.findUnique.mockResolvedValue(existingUser);

        const res = await service.verifyOtp('+919876543210', '1234');

        expect(res.success).toBe(true);
        expect(res.user).toEqual(existingUser);
        expect(prisma.user.create).not.toHaveBeenCalled();

        const decoded = jwt.verify(res.token!, 'test-secret') as any;
        expect(decoded.id).toBe('u1');
        expect(decoded.phone).toBe('+919876543210');
    });

    it('verifyOtp creates new user when phone does not exist', async () => {
        const newUser = { id: 'u2', phone: '+919999999999', role: 'BOTH', kycTier: 'NONE' };
        prisma.user.findUnique.mockResolvedValue(null);
        prisma.user.create.mockResolvedValue(newUser);

        const res = await service.verifyOtp('+919999999999', '1234');

        expect(res.success).toBe(true);
        expect(prisma.user.create).toHaveBeenCalledWith({
            data: { phone: '+919999999999', role: 'BOTH', kycTier: 'NONE' },
        });
        expect(res.user).toEqual(newUser);
    });
});
