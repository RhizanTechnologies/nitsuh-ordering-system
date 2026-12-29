import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AccessGuard, RequirePage } from '../auth/access.guard';
import { AnalyticsService } from './analytics.service';

@UseGuards(AuthGuard('jwt'), AccessGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private analyticsService: AnalyticsService) {}

  @RequirePage('profit')
  @Get('dashboard')
  async getDashboard(
    @Query('timeframe') timeframe?: 'day' | 'week' | 'month' | 'year',
  ) {
    return this.analyticsService.getExecutiveDashboard(timeframe);
  }
}
