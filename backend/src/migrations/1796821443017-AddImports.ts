import { MigrationInterface, QueryRunner } from "typeorm";

export class AddImports1796821443017 implements MigrationInterface {
    name = 'AddImports1796821443017'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."import_status" AS ENUM('pending', 'processing', 'completed', 'failed', 'rolled_back')`);
        await queryRunner.query(`CREATE TABLE "imports" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "account_id" uuid NOT NULL, "filename" character varying(255) NOT NULL, "status" "public"."import_status" NOT NULL DEFAULT 'pending', "mapping" jsonb NOT NULL, "total_rows" integer NOT NULL DEFAULT '0', "imported_count" integer NOT NULL DEFAULT '0', "duplicate_count" integer NOT NULL DEFAULT '0', "error_count" integer NOT NULL DEFAULT '0', "errors" jsonb NOT NULL DEFAULT '[]', "failure_reason" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "completed_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_ea10c62f5eb1d75e83d8b5225db" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_16c61344aa0186cfc4ddf21c82" ON "imports"  ("user_id", "created_at") `);
        await queryRunner.query(`ALTER TABLE "transactions" ADD "import_id" uuid`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD "dedupe_hash" character varying(64)`);
        await queryRunner.query(`CREATE INDEX "IDX_d70b5c1cf157c6e2c47d20c095" ON "transactions"  ("import_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_19bdda601cb97745ee2a84861e" ON "transactions"  ("account_id", "dedupe_hash") WHERE "dedupe_hash" IS NOT NULL`);
        await queryRunner.query(`ALTER TABLE "imports" ADD CONSTRAINT "FK_03e69994a0b9e3084b4790f8d7b" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "imports" ADD CONSTRAINT "FK_63d0000f82470f50fe1c185cb89" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "FK_d70b5c1cf157c6e2c47d20c0953" FOREIGN KEY ("import_id") REFERENCES "imports"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "FK_d70b5c1cf157c6e2c47d20c0953"`);
        await queryRunner.query(`ALTER TABLE "imports" DROP CONSTRAINT "FK_63d0000f82470f50fe1c185cb89"`);
        await queryRunner.query(`ALTER TABLE "imports" DROP CONSTRAINT "FK_03e69994a0b9e3084b4790f8d7b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_19bdda601cb97745ee2a84861e"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d70b5c1cf157c6e2c47d20c095"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP COLUMN "dedupe_hash"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP COLUMN "import_id"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_16c61344aa0186cfc4ddf21c82"`);
        await queryRunner.query(`DROP TABLE "imports"`);
        await queryRunner.query(`DROP TYPE "public"."import_status"`);
    }

}
