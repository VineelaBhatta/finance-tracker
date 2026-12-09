import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, type SelectQueryBuilder } from 'typeorm';
import { DEFAULT_CATEGORIES } from '../config/default-categories.js';
import type { CreateCategoryDto, UpdateCategoryDto } from '../dto/category.dto.js';
import { Budget } from '../entities/budget.entity.js';
import { Category } from '../entities/category.entity.js';
import { Rule } from '../entities/rule.entity.js';
import { Transaction } from '../entities/transaction.entity.js';

export interface CategoryView {
  id: string;
  name: string;
  type: Category['type'];
  color: string;
  /** How many transactions and rules would be affected if this category were deleted. */
  transactionCount: number;
  ruleCount: number;
  budgetCount: number;
}

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(Transaction) private readonly transactions: Repository<Transaction>,
    @InjectRepository(Rule) private readonly rules: Repository<Rule>,
    @InjectRepository(Budget) private readonly budgets: Repository<Budget>,
  ) {}

  async list(userId: string): Promise<CategoryView[]> {
    const rows = await this.categories.find({ where: { userId }, order: { type: 'ASC', name: 'ASC' } });
    const [txCounts, ruleCounts, budgetCounts] = await Promise.all([
      this.countBy(this.transactions.createQueryBuilder('t').where('t.userId = :userId', { userId }), 't.categoryId'),
      this.countBy(this.rules.createQueryBuilder('r').where('r.userId = :userId', { userId }), 'r.categoryId'),
      this.countBy(this.budgets.createQueryBuilder('b').where('b.userId = :userId', { userId }), 'b.categoryId'),
    ]);
    return rows.map((c) => this.toView(c, txCounts.get(c.id) ?? 0, ruleCounts.get(c.id) ?? 0, budgetCounts.get(c.id) ?? 0));
  }

  async create(userId: string, dto: CreateCategoryDto): Promise<CategoryView> {
    await this.assertNameFree(userId, dto.name);
    const saved = await this.categories.save(
      this.categories.create({ userId, name: dto.name, type: dto.type, color: dto.color }),
    );
    return this.toView(saved, 0, 0, 0);
  }

  async update(userId: string, id: string, dto: UpdateCategoryDto): Promise<CategoryView> {
    const category = await this.findOwned(userId, id);
    if (dto.name !== undefined && dto.name.toLowerCase() !== category.name.toLowerCase()) {
      await this.assertNameFree(userId, dto.name);
    }
    if (dto.name !== undefined) category.name = dto.name;
    if (dto.type !== undefined) category.type = dto.type;
    if (dto.color !== undefined) category.color = dto.color;
    await this.categories.save(category);
    const [view] = (await this.list(userId)).filter((c) => c.id === id);
    return view;
  }

  /**
   * Deleting a category deletes its rules (FK cascade) and uncategorises its transactions (FK set null).
   * The FK can't reset `category_source`, so that is cleared here, in the same database transaction.
   */
  async remove(userId: string, id: string): Promise<void> {
    const category = await this.findOwned(userId, id);
    await this.categories.manager.transaction(async (manager) => {
      await manager.update(Transaction, { userId, categoryId: id }, { categorySource: null });
      await manager.remove(category);
    });
  }

  /** Throws 404 (not 403) for other users' categories so existence isn't revealed. */
  async findOwned(userId: string, id: string): Promise<Category> {
    const category = await this.categories.findOneBy({ id, userId });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  seedDefaults(userId: string) {
    return this.categories.insert(DEFAULT_CATEGORIES.map((c) => ({ ...c, userId })));
  }

  private async assertNameFree(userId: string, name: string) {
    const clash = await this.categories
      .createQueryBuilder('c')
      .where('c.userId = :userId AND LOWER(c.name) = LOWER(:name)', { userId, name })
      .getExists();
    if (clash) throw new ConflictException('A category with this name already exists');
  }

  private async countBy(qb: SelectQueryBuilder<Transaction> | SelectQueryBuilder<Rule> | SelectQueryBuilder<Budget>, column: string) {
    const rows = await qb
      .select(column, 'categoryId')
      .addSelect('COUNT(*)', 'count')
      .andWhere(`${column} IS NOT NULL`)
      .groupBy(column)
      .getRawMany<{ categoryId: string; count: string }>();
    return new Map(rows.map((r) => [r.categoryId, Number(r.count)]));
  }

  private toView(c: Category, transactionCount: number, ruleCount: number, budgetCount: number): CategoryView {
    return { id: c.id, name: c.name, type: c.type, color: c.color, transactionCount, ruleCount, budgetCount };
  }
}
