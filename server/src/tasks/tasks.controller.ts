import { Controller, Post, Get, Body, Param, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { TasksService } from './tasks.service';
import { IsString, IsNumber, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';

class CreateTaskDto {
    @IsString()
    creatorId: string; // In production, extract from JWT

    @IsString()
    title: string;

    @IsString()
    description: string;

    @IsNumber()
    @Min(1)
    @Type(() => Number)
    price: number;

    @IsNumber()
    @Type(() => Number)
    pickupLat: number;

    @IsNumber()
    @Type(() => Number)
    pickupLng: number;

    @IsOptional()
    @IsNumber()
    @Type(() => Number)
    dropLat?: number;

    @IsOptional()
    @IsNumber()
    @Type(() => Number)
    dropLng?: number;
}

class ClaimTaskDto {
    @IsString()
    workerId: string; // In production, extract from JWT
}

class OtpActionDto {
    @IsString()
    workerId: string;

    @IsString()
    otp: string;
}

class NearbyQueryDto {
    @IsNumber()
    @Type(() => Number)
    lat: number;

    @IsNumber()
    @Type(() => Number)
    lng: number;

    @IsOptional()
    @IsNumber()
    @Type(() => Number)
    radius?: number;
}

@Controller('tasks')
export class TasksController {
    constructor(private readonly tasksService: TasksService) { }

    @Post()
    async createTask(@Body() dto: CreateTaskDto) {
        return this.tasksService.createTask(dto);
    }

    @Get('nearby')
    async findNearby(@Query() query: NearbyQueryDto) {
        return this.tasksService.findNearbyTasks(query.lat, query.lng, query.radius);
    }

    @Get(':id')
    async getTask(@Param('id') id: string, @Query('userId') userId?: string) {
        console.log(`🔎 [API] GET /tasks/${id} (userId: ${userId})`);
        return this.tasksService.getTask(id, userId);
    }

    @Post(':id/claim')
    @HttpCode(HttpStatus.OK)
    async claimTask(@Param('id') id: string, @Body() dto: ClaimTaskDto) {
        return this.tasksService.claimTask(id, dto.workerId);
    }

    @Post(':id/start')
    @HttpCode(HttpStatus.OK)
    async startTask(@Param('id') id: string, @Body() dto: OtpActionDto) {
        return this.tasksService.startTask(id, dto.workerId, dto.otp);
    }

    @Post(':id/complete')
    @HttpCode(HttpStatus.OK)
    async completeTask(@Param('id') id: string, @Body() dto: OtpActionDto) {
        return this.tasksService.completeTask(id, dto.workerId, dto.otp);
    }
    @Get('user/:userId')
    async getUserTasks(@Param('userId') userId: string, @Query('role') role: 'creator' | 'worker') {
        return this.tasksService.getUserTasks(userId, role);
    }

    @Post(':id/cancel')
    @HttpCode(HttpStatus.OK)
    async cancelTask(@Param('id') id: string, @Body() dto: { creatorId: string }) {
        return this.tasksService.cancelTask(id, dto.creatorId);
    }
}
