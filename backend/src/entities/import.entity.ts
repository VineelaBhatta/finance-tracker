import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Account } from './account.entity.js';
import { User } from './user.entity.js';

export enum ImportStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ROLLED_BACK = 'rolled_back',
}

export interface ImportRowError {
  line: number;
  message: string;
}

@Entity('imports')
@Index(['userId', 'createdAt'])
export class Import {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'account_id' })
  account: Relation<Account>;

  @Column({ type: 'varchar', length: 255 })
  filename: string;

  @Column({ type: 'enum', enum: ImportStatus, enumName: 'import_status', default: ImportStatus.PENDING })
  status: ImportStatus;

  /** The column mapping the user confirmed, kept so the job can re-parse the stored file. */
  @Column({ type: 'jsonb' })
  mapping: object;

  @Column({ name: 'total_rows', type: 'int', default: 0 })
  totalRows: number;

  @Column({ name: 'imported_count', type: 'int', default: 0 })
  importedCount: number;

  @Column({ name: 'duplicate_count', type: 'int', default: 0 })
  duplicateCount: number;

  @Column({ name: 'error_count', type: 'int', default: 0 })
  errorCount: number;

  /** The first 100 row-level problems (the full count is in error_count). */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  errors: ImportRowError[];

  /** Set when the whole job failed, e.g. the file could not be read. */
  @Column({ name: 'failure_reason', type: 'text', nullable: true })
  failureReason: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date | null;
}
