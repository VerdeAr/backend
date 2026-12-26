import type { MigrationInterface, QueryRunner } from "typeorm";

// VER-124: formas de pagamento do RF-34. O checkout depende delas, então não podem
// existir só no seed, que é manual e não roda no deploy.
export class SeedPaymentMethods1796688000000 implements MigrationInterface {
	name = "SeedPaymentMethods1796688000000";

	public async up(queryRunner: QueryRunner): Promise<void> {
		// Bancos que já rodaram o seed mantêm os registros (e os IDs) existentes
		await queryRunner.query(
			`INSERT INTO "payment_methods" ("description") ` +
				`VALUES ('Cartão'), ('PIX'), ('Dinheiro'), ('Boleto') ` +
				`ON CONFLICT ("description") DO NOTHING`,
		);
	}

	public async down(): Promise<void> {
		// Não remove nada: os registros podem ter vindo do seed, e a FK de payments
		// (ON DELETE SET NULL) apagaria a forma de pagamento das vendas já feitas.
	}
}
