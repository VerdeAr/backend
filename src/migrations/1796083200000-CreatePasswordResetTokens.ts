import type { MigrationInterface, QueryRunner } from "typeorm";

// VER-120: tokens de redefinição de senha (só o hash SHA-256, uso único e com prazo)
export class CreatePasswordResetTokens1796083200000
	implements MigrationInterface
{
	name = "CreatePasswordResetTokens1796083200000";

	public async up(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(
			`CREATE TABLE "password_reset_tokens" (` +
				`"id" uuid NOT NULL DEFAULT uuid_generate_v4(), ` +
				`"user_id" uuid NOT NULL, ` +
				`"token_hash" character varying(64) NOT NULL, ` +
				`"expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, ` +
				`"used_at" TIMESTAMP WITH TIME ZONE, ` +
				`"created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), ` +
				`CONSTRAINT "UQ_password_reset_tokens_token_hash" UNIQUE ("token_hash"), ` +
				`CONSTRAINT "PK_password_reset_tokens" PRIMARY KEY ("id"))`,
		);
		await queryRunner.query(
			`CREATE INDEX "IDX_password_reset_tokens_user_id" ON "password_reset_tokens" ("user_id")`,
		);
		await queryRunner.query(
			`ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "FK_password_reset_tokens_user_id" ` +
				`FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
		);
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(
			`ALTER TABLE "password_reset_tokens" DROP CONSTRAINT "FK_password_reset_tokens_user_id"`,
		);
		await queryRunner.query(
			`DROP INDEX "public"."IDX_password_reset_tokens_user_id"`,
		);
		await queryRunner.query(`DROP TABLE "password_reset_tokens"`);
	}
}
