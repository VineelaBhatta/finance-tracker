import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';
import { Category } from './category.entity.js';
import { bigintToNumber } from './money.transformer.js';
import { User } from './user.entity.js';

/**
 * A recurring monthly spending limit: for one category, or (category_id NULL) for ALL spending.
 * Two partial unique indexes allow one budget per category+currency and one overall budget per
 * currency. A plain unique index would not work because NULLs never compare equal in SQL.
 */
@Entity('budgets')
@Index(['userId', 'categoryId', 'currency'], { unique: true, where: '"category_id" IS NOT NULL' })
@Index(['userId', 'currency'], { unique: true, where: '"category_id" IS NULL' })
export class Budget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;

  // Deleting a category deletes its budgets.
  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  categoryId: string | null;

  @ManyToOne(() => Category, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'category_id' })
  category: Relation<Category> | null;

  @Column({ type: 'char', length: 3, default: 'INR' })
  currency: string;

  /** Monthly limit in integer minor units. */
  @Column({ type: 'bigint', transformer: bigintToNumber })
  amount: number;

  /** Alert once this percentage of the limit is used. */
  @Column({ name: 'alert_threshold', type: 'int', default: 80 })
  alertThreshold: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
