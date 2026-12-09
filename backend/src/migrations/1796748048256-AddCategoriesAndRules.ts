import { MigrationInterface, QueryRunner } from "typeorm";

export class AddCategoriesAndRules1796748048256 implements MigrationInterface {
    name = 'AddCategoriesAndRules1796748048256'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."category_type" AS ENUM('expense', 'income')`);
        await queryRunner.query(`CREATE TABLE "categories" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "name" character varying(60) NOT NULL, "type" "public"."category_type" NOT NULL, "color" character varying(7) NOT NULL DEFAULT '#64748b', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_48f0690983e955b500b4a3e0293" UNIQUE ("user_id", "name"), CONSTRAINT "PK_24dbc6126a28ff948da33e97d3b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_2296b7fe012d95646fa41921c8" ON "categories"  ("user_id") `);
        await queryRunner.query(`CREATE TYPE "public"."rule_match_type" AS ENUM('contains', 'starts_with')`);
        await queryRunner.query(`CREATE TABLE "rules" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "category_id" uuid NOT NULL, "match_type" "public"."rule_match_type" NOT NULL, "pattern" character varying(100) NOT NULL, "priority" integer NOT NULL DEFAULT '100', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_10fef696a7d61140361b1b23608" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_a25301750f8ef387215a9c6043" ON "rules"  ("user_id") `);
        await queryRunner.query(`ALTER TABLE "transactions" ADD "category_id" uuid`);
        await queryRunner.query(`CREATE TYPE "public"."category_source" AS ENUM('manual', 'rule')`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD "category_source" "public"."category_source"`);
        await queryRunner.query(`CREATE INDEX "IDX_c9e41213ca42d50132ed7ab2b0" ON "transactions"  ("category_id") `);
        await queryRunner.query(`ALTER TABLE "categories" ADD CONSTRAINT "FK_2296b7fe012d95646fa41921c8b" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "rules" ADD CONSTRAINT "FK_a25301750f8ef387215a9c6043b" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "rules" ADD CONSTRAINT "FK_82d72999266cf5aed89fc4614f3" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "FK_c9e41213ca42d50132ed7ab2b0f" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);

        // Give users who registered before this migration the same starter categories new users get.
        // (A migration is a frozen snapshot, so this list is intentionally duplicated from the app code.)
        await queryRunner.query(`
            INSERT INTO "categories" ("user_id", "name", "type", "color")
            SELECT u."id", d."name", d."type"::"public"."category_type", d."color"
            FROM "users" u
            CROSS JOIN (VALUES
                ('Food & Dining', 'expense', '#f97316'),
                ('Groceries', 'expense', '#84cc16'),
                ('Rent & Housing', 'expense', '#6366f1'),
                ('Transport', 'expense', '#0ea5e9'),
                ('Shopping', 'expense', '#ec4899'),
                ('Bills & Utilities', 'expense', '#eab308'),
                ('Health', 'expense', '#ef4444'),
                ('Entertainment', 'expense', '#a855f7'),
                ('Travel', 'expense', '#14b8a6'),
                ('Other', 'expense', '#64748b'),
                ('Salary', 'income', '#10b981'),
                ('Interest', 'income', '#22c55e'),
                ('Other income', 'income', '#06b6d4')
            ) AS d("name", "type", "color")
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "FK_c9e41213ca42d50132ed7ab2b0f"`);
        await queryRunner.query(`ALTER TABLE "rules" DROP CONSTRAINT "FK_82d72999266cf5aed89fc4614f3"`);
        await queryRunner.query(`ALTER TABLE "rules" DROP CONSTRAINT "FK_a25301750f8ef387215a9c6043b"`);
        await queryRunner.query(`ALTER TABLE "categories" DROP CONSTRAINT "FK_2296b7fe012d95646fa41921c8b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c9e41213ca42d50132ed7ab2b0"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP COLUMN "category_source"`);
        await queryRunner.query(`DROP TYPE "public"."category_source"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP COLUMN "category_id"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a25301750f8ef387215a9c6043"`);
        await queryRunner.query(`DROP TABLE "rules"`);
        await queryRunner.query(`DROP TYPE "public"."rule_match_type"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2296b7fe012d95646fa41921c8"`);
        await queryRunner.query(`DROP TABLE "categories"`);
        await queryRunner.query(`DROP TYPE "public"."category_type"`);
    }

}
