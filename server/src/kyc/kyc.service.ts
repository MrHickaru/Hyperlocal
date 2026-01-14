import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { KycStatus, KycTier } from '@prisma/client';
import { createHash } from 'crypto';

@Injectable()
export class KycService {
    private readonly logger = new Logger(KycService.name);

    constructor(
        private prisma: PrismaService,
    ) { }

    async submitKyc(userId: string, data: { documentType: 'AADHAAR' | 'PAN', documentNumber: string }) {
        this.logger.log(`KYC submission received for ${userId}`);

        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new NotFoundException('User not found');

        // Hash the document number for compliance (never store raw)
        const documentHash = createHash('sha256').update(data.documentNumber).digest('hex');

        // Check if this document is already used by someone else
        const existingKyc = await this.prisma.kyc.findFirst({
            where: {
                aadhaarHash: data.documentType === 'AADHAAR' ? documentHash : undefined,
                // We'd add PAN hash here too in a real app
                NOT: { userId }
            }
        });

        if (existingKyc) {
            this.logger.warn(`Document already registered to another user: ${userId}`);
            throw new BadRequestException('This document is already registered to another account');
        }

        // Create or update KYC record
        const kyc = await this.prisma.kyc.upsert({
            where: { userId },
            create: {
                userId,
                status: KycStatus.PENDING,
                aadhaarHash: data.documentType === 'AADHAAR' ? documentHash : null,
                panVerified: data.documentType === 'PAN',
            },
            update: {
                status: KycStatus.PENDING,
                aadhaarHash: data.documentType === 'AADHAAR' ? documentHash : undefined,
                panVerified: data.documentType === 'PAN' ? true : undefined,
                updatedAt: new Date(),
            }
        });

        // Trigger mock verification (AUTO-SUCCESS in 5 seconds)
        this.mockVerifyProcess(userId, data.documentType);

        return { success: true, status: KycStatus.PENDING };
    }

    async getStatus(userId: string) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            include: { kyc: true }
        });
        if (!user) throw new NotFoundException('User not found');

        return {
            kycTier: user.kycTier,
            overallStatus: user.kyc?.status || 'NONE',
            aadhaarVerified: !!user.kyc?.aadhaarHash,
            panVerified: !!user.kyc?.panVerified,
            isPending: user.kyc?.status === KycStatus.PENDING,
            rejectionReason: user.kyc?.rejectionReason,
        };
    }

    /**
     * Simulation of 3rd party verification (Aadhaar/PAN API)
     */
    private async mockVerifyProcess(userId: string, type: string) {
        setTimeout(async () => {
            try {
                // In production, this would be a webhook from a provider like Digilocker/HyperVerge
                await this.prisma.$transaction(async (tx) => {
                    const user = await tx.user.findUnique({ where: { id: userId } });
                    if (!user) return;

                    await tx.kyc.update({
                        where: { userId },
                        data: {
                            status: KycStatus.VERIFIED,
                            verifiedAt: new Date(),
                        }
                    });

                    // Only upgrade tier, never downgrade
                    let newTier = user.kycTier;
                    if (type === 'AADHAAR') {
                        newTier = KycTier.FULL;
                    } else if (type === 'PAN' && user.kycTier === KycTier.NONE) {
                        newTier = KycTier.PHONE_ONLY;
                    }

                    if (newTier !== user.kycTier) {
                        await tx.user.update({
                            where: { id: userId },
                            data: { kycTier: newTier }
                        });
                    }
                });
                this.logger.log(`KYC document auto-verified (Mock) for ${userId}`);
            } catch (error) {
                this.logger.error(`Failed to auto-verify KYC for ${userId}: ${error.message}`);
            }
        }, 5000);
    }
}
