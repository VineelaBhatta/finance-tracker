import { MigrationInterface, QueryRunner } from "typeorm";

export class AddDemoUsers1796824961071 implements MigrationInterface {
    name = 'AddDemoUsers1796824961071'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD "is_demo" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "is_demo"`);
    }

}
