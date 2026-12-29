import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { NotificationsService } from './notifications.service';

@UseGuards(AuthGuard('jwt'))
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('vapid-public-key')
  getVapidPublicKey() {
    return this.notificationsService.getVapidPublicKey();
  }

  @Post('subscribe')
  subscribe(@Req() req: any, @Body() body: { subscription: any }) {
    return this.notificationsService.saveSubscription(
      req.user.id,
      req.user.role,
      body.subscription,
    );
  }

  @Post('unsubscribe')
  unsubscribe(@Body() body: { endpoint: string }) {
    return this.notificationsService.removeSubscription(body.endpoint);
  }

  @Get()
  getForRole(@Req() req: any, @Query('since') since?: string) {
    const parsedSince = since ? parseInt(since, 10) : undefined;
    return this.notificationsService.getNotificationsForRole(req.user.role, req.user.id, parsedSince);
  }
}
