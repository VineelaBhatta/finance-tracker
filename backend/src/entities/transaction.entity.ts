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
import { Account } from './account.entity.js';
import { Category } from './category.entity.js';
import { Import } from './import.entity.js';
import { bigintToNumber } from './money.transformer.js';
import { User } from './user.entity.js';

export enum CategorySource {
  /** Chosen by the user: rules never overwrite it. */
  MANUAL = 'manual',
  /** Assigned by a rule: may be re-evaluated when rules change. */
  RULE = 'rule',
}

@Entity('transactions')
@Index(['userId', 'date'])
// A given statement row can be imported into an account only once. Manually entered
// transactions have no hash, so the index only covers imported rows.
@Index(['accountId', 'dedupeHash'], { unique: true, where: '"dedupe_hash" IS NOT NULL' })
export class Transaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;

  @Index()
  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'account_id' })
  account: Relation<Account>;

  @Index()
  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  categoryId: string | null;

  // Deleting a category leaves its transactions uncategorised.
  @ManyToOne(() => Category, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'category_id' })
  category: Relation<Category> | null;

  @Column({
    name: 'category_source',
    type: 'enum',
    enum: CategorySource,
    enumName: 'category_source',
    nullable: true,
  })
  categorySource: CategorySource | null;

  // Which import created this transaction (null for manual ones). Rolling back deletes by this.
  @Index()
  @Column({ name: 'import_id', type: 'uuid', nullable: true })
  importId: string | null;

  @ManyToOne(() => Import, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'import_id' })
  import: Relation<Import> | null;

  @Column({ name: 'dedupe_hash', type: 'varchar', length: 64, nullable: true })
  dedupeHash: string | null;

  // Calendar date as 'YYYY-MM-DD' (no time zone).
  @Column({ type: 'date' })
  date: string;

  // Signed integer minor units: money out is negative, money in is positive.
  @Column({ type: 'bigint', transformer: bigintToNumber })
  amount: number;

  @Column({ type: 'varchar', length: 255 })
  description: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
