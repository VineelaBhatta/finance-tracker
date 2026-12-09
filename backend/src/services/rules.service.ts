import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { CreateRuleDto, UpdateRuleDto } from '../dto/rule.dto.js';
import { Rule } from '../entities/rule.entity.js';
import { CategoriesService } from './categories.service.js';
import { sortRules } from './rule-engine.js';

export interface RuleView {
  id: string;
  categoryId: string;
  matchType: Rule['matchType'];
  pattern: string;
  priority: number;
}

@Injectable()
export class RulesService {
  constructor(
    @InjectRepository(Rule) private readonly rules: Repository<Rule>,
    private readonly categories: CategoriesService,
  ) {}

  /** All of the user's rules in evaluation order. Also used by the transactions service. */
  async listForUser(userId: string): Promise<Rule[]> {
    return sortRules(await this.rules.findBy({ userId }));
  }

  async list(userId: string): Promise<RuleView[]> {
    return (await this.listForUser(userId)).map(toView);
  }

  async create(userId: string, dto: CreateRuleDto): Promise<RuleView> {
    await this.categories.findOwned(userId, dto.categoryId);
    const saved = await this.rules.save(
      this.rules.create({
        userId,
        categoryId: dto.categoryId,
        matchType: dto.matchType,
        pattern: dto.pattern,
        priority: dto.priority,
      }),
    );
    return toView(saved);
  }

  async update(userId: string, id: string, dto: UpdateRuleDto): Promise<RuleView> {
    const rule = await this.findOwned(userId, id);
    if (dto.categoryId !== undefined && dto.categoryId !== rule.categoryId) {
      await this.categories.findOwned(userId, dto.categoryId);
      rule.categoryId = dto.categoryId;
    }
    if (dto.matchType !== undefined) rule.matchType = dto.matchType;
    if (dto.pattern !== undefined) rule.pattern = dto.pattern;
    if (dto.priority !== undefined) rule.priority = dto.priority;
    return toView(await this.rules.save(rule));
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.rules.remove(await this.findOwned(userId, id));
  }

  private async findOwned(userId: string, id: string) {
    const rule = await this.rules.findOneBy({ id, userId });
    if (!rule) throw new NotFoundException('Rule not found');
    return rule;
  }
}

const toView = (r: Rule): RuleView => ({
  id: r.id,
  categoryId: r.categoryId,
  matchType: r.matchType,
  pattern: r.pattern,
  priority: r.priority,
});
