import { MigrationInterface, QueryRunner } from "typeorm";

export class AddBudgets1796824050481 implements MigrationInterface {
    name = 'AddBudgets1796824050481'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "budgets" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "category_id" uuid, "currency" character(3) NOT NULL DEFAULT 'INR', "amount" bigint NOT NULL, "alert_threshold" integer NOT NULL DEFAULT '80', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_9c8a51748f82387644b773da482" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_97b72c63a58f0c793e118a18ff" ON "budgets"  ("user_id", "currency") WHERE "category_id" IS NULL`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_c2fb9eb321c1abfa8f68eaa94c" ON "budgets"  ("user_id", "category_id", "currency") WHERE "category_id" IS NOT NULL`);
        await queryRunner.query(`ALTER TABLE "budgets" ADD CONSTRAINT "FK_5d25d8bbd6c209261dfe04558f1" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "budgets" ADD CONSTRAINT "FK_4bb589bf6db49e8c1fd6af05f49" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "budgets" DROP CONSTRAINT "FK_4bb589bf6db49e8c1fd6af05f49"`);
        await queryRunner.query(`ALTER TABLE "budgets" DROP CONSTRAINT "FK_5d25d8bbd6c209261dfe04558f1"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c2fb9eb321c1abfa8f68eaa94c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_97b72c63a58f0c793e118a18ff"`);
        await queryRunner.query(`DROP TABLE "budgets"`);
    }

}
