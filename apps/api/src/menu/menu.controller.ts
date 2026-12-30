import { Controller, Get, Post, Patch, Delete, Param, Body, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AccessGuard, RequirePage } from '../auth/access.guard';
import { MenuService } from './menu.service';
import { fetchImageFromLink } from './image-link';

@UseGuards(AuthGuard('jwt'), AccessGuard)
@Controller('menu')
export class MenuController {
  constructor(private menuService: MenuService) {}

  @RequirePage('products', 'staff')
  @Post('image-from-link')
  async imageFromLink(@Body() body: { link: string }) {
    return { dataUrl: await fetchImageFromLink(body?.link) };
  }

  @Get('categories')
  async getCategories() {
    return this.menuService.getCategories();
  }

  @RequirePage('products')
  @Post('categories')
  async createCategory(
    @Body()
    body: {
      name: string;
      displayOrder?: number;
      iconName?: string;
      badgeColor?: string;
    },
  ) {
    return this.menuService.createCategory(body);
  }

  @RequirePage('products')
  @Patch('categories/:id')
  async updateCategory(
    @Param('id') id: string,
    @Body()
    body: {
      name: string;
      displayOrder?: number;
      iconName?: string;
      badgeColor?: string;
    },
  ) {
    return this.menuService.updateCategory(id, body);
  }

  @RequirePage('products')
  @Delete('categories/:id')
  async deleteCategory(@Param('id') id: string) {
    return this.menuService.deleteCategory(id);
  }

  @Get('items')
  async getItems(@Query('categoryId') categoryId?: string) {
    return this.menuService.getMenuItems(categoryId);
  }

  @RequirePage('products')
  @Post('items')
  async createMenuItem(
    @Body()
    body: {
      name: string;
      categoryId: string;
      price: number;
      description?: string;
      prepSection?: string;
      isDirectSale?: boolean;
      imageUrl?: string;
    },
  ) {
    return this.menuService.createMenuItem(body);
  }

  @RequirePage('products')
  @Patch('items/:id')
  async updateMenuItem(
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      categoryId?: string;
      price?: number;
      description?: string;
      prepSection?: string;
      isDirectSale?: boolean;
      imageUrl?: string;
      isAvailable?: boolean;
    },
  ) {
    return this.menuService.updateMenuItem(id, body);
  }

  @RequirePage('products')
  @Delete('items/:id')
  async deleteMenuItem(@Param('id') id: string) {
    return this.menuService.deleteMenuItem(id);
  }

  @RequirePage('products', 'inventory')
  @Post('items/:id/recipe')
  async saveItemRecipe(
    @Param('id') id: string,
    @Body()
    body: {
      yieldPortions?: number;
      ingredients?: { ingredientId: string; quantity: number; unitId?: string }[];
      ingredientsList?: { ingredientId: string; quantity: number; unitId?: string }[];
    },
  ) {
    const list = body.ingredients || body.ingredientsList || [];
    return this.menuService.saveRecipe(id, body.yieldPortions || 1, list);
  }

  @Get('tables')
  async getTables() {
    return this.menuService.getTables();
  }

  @RequirePage('tables')
  @Post('tables')
  async createTable(
    @Body() body: { tableNumber: string; capacity?: number; status?: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' },
  ) {
    return this.menuService.createTable(body);
  }

  @RequirePage('tables')
  @Patch('tables/:id')
  async updateTable(
    @Param('id') id: string,
    @Body() body: { tableNumber?: string; capacity?: number; status?: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' },
  ) {
    return this.menuService.updateTable(id, body);
  }

  @RequirePage('tables')
  @Delete('tables/:id')
  async deleteTable(@Param('id') id: string) {
    return this.menuService.deleteTable(id);
  }

  // --- ADD-ONS ENDPOINTS ---
  @Get('addons')
  async getAddons() {
    return this.menuService.getAllAddons();
  }

  @RequirePage('products')
  @Post('addons')
  async createAddon(
    @Body()
    body: {
      name: string;
      price: number;
      ingredientId?: string;
      quantity?: number;
      unitId?: string;
      categoryId?: string;
      menuItemId?: string;
    },
  ) {
    return this.menuService.createAddon(body);
  }

  @RequirePage('products')
  @Patch('addons/:id')
  async updateAddon(
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      price?: number;
      ingredientId?: string | null;
      quantity?: number;
      unitId?: string | null;
      categoryId?: string | null;
      menuItemId?: string | null;
      isActive?: boolean;
    },
  ) {
    return this.menuService.updateAddon(id, body);
  }

  @RequirePage('products')
  @Delete('addons/:id')
  async deleteAddon(@Param('id') id: string) {
    return this.menuService.deleteAddon(id);
  }
}
