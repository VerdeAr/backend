import { describe, expect, it } from "vitest";
import { AppDataSource } from "@/config/database";
import { SeedPaymentMethods1796688000000 } from "@/migrations/1796688000000-SeedPaymentMethods";

describe("migration das formas de pagamento (VER-124)", () => {
	it("preenche a tabela vazia sem o seed e não duplica nem troca os registros", async () => {
		const migration = new SeedPaymentMethods1796688000000();
		const queryRunner = AppDataSource.createQueryRunner();
		const listMethods = (): Promise<{ id: string; description: string }[]> =>
			queryRunner.query(
				`SELECT "id", "description" FROM "payment_methods" ORDER BY "description"`,
			);

		// A suíte sempre roda o seed, então a tabela é esvaziada em uma transação que é
		// desfeita no final, sem afetar os outros testes
		await queryRunner.connect();
		await queryRunner.startTransaction();
		try {
			await queryRunner.query(`DELETE FROM "payment_methods"`);
			expect(await listMethods()).toHaveLength(0);

			await migration.up(queryRunner);
			const inserted = await listMethods();
			expect(inserted.map((method) => method.description).sort()).toEqual(
				["Boleto", "Cartão", "Dinheiro", "PIX"].sort(),
			);

			await migration.up(queryRunner);
			expect(await listMethods()).toEqual(inserted);
		} finally {
			await queryRunner.rollbackTransaction();
			await queryRunner.release();
		}
	});
});
