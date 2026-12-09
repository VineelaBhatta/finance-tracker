import { DataSource } from 'typeorm';
import { Account } from './entities/account.entity.js';
import { Budget } from './entities/budget.entity.js';
import { Category } from './entities/category.entity.js';
import { Import } from './entities/import.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { Rule } from './entities/rule.entity.js';
import { Transaction } from './entities/transaction.entity.js';
import { User } from './entities/user.entity.js';

// Used only by the TypeORM CLI (migration scripts); the app configures its own connection.
// Run via `node --env-file=.env`, see the migration:* npm scripts.
export default new DataSource({
  type: 'postgres',
  host: process.env.POSTGRES_HOST,
  port: Number(process.env.POSTGRES_PORT),
  username: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
  entities: [User, RefreshToken, Account, Transaction, Category, Rule, Import, Budget],
  migrations: ['dist/migrations/*.js'],
});
