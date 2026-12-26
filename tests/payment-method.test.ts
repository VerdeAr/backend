import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AppDataSource } from "@/config/database";
import { SeedPaymentMethods1796688000000 } from "@/migrations/1796688000000-SeedPaymentMethods";
import {
	type CreatedProduct,
	createProduct,
	placeOrder,
	type RegisteredUser,
	registerUser,
} from "./helpers/factories";

interface SentEmail {
	to: string;
	subject: string;
	text: string;
}

// Resend simulado: nenhum e-mail real é enviado
const { sendMock } = vi.hoisted(() => ({
	sendMock: vi.fn(async (_email: SentEmail) => ({
		data: { id: "email-simulado" },
		error: null,
	})),
}));

vi.mock("resend", () => ({
	Resend: class {
		emails = { send: sendMock };
	},
}));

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

describe("forma de pagamento no checkout (VER-124)", () => {
	const INITIAL_STOCK = 10;
	let seller: RegisteredUser;
	let customer: RegisteredUser;
	let product: CreatedProduct;

	beforeAll(async () => {
		vi.stubEnv("RESEND_API_KEY", "re_chave_de_teste");
		vi.stubEnv("EMAIL_FROM", "VerdeAr <nao-responda@teste.verdear.dev>");
		seller = await registerUser("VENDEDOR");
		customer = await registerUser("CLIENTE");
		product = await createProduct(seller.client, { stock: INITIAL_STOCK });
	});

	afterAll(() => {
		vi.unstubAllEnvs();
	});

	it.each(["PIX", "Dinheiro", "Cartão"])(
		"%s aparece no histórico, no pedido, no detalhe do produtor e no e-mail",
		async (method) => {
			const saleId = await placeOrder(
				customer.client,
				[{ productId: product.id, quantity: 1 }],
				"RETIRADA",
				method,
			);

			const history = await customer.client.get("/vendas/minhas-compras");
			const purchase = history.body.find(
				(item: { id: string }) => item.id === saleId,
			);
			expect(purchase.payments[0].payment_method).toBe(method);

			// Rota usada pela tela de pedido confirmado
			const order = await customer.client.get(`/vendas/${saleId}`);
			expect(order.body.payments[0].payment_method).toBe(method);

			const sellerOrder = await seller.client.get(
				`/vendedor/pedidos/${saleId}`,
			);
			expect(sellerOrder.body.payment_method).toBe(method);

			// O e-mail sai em segundo plano, depois da resposta do checkout
			const subject = `Pedido #${saleId.slice(0, 8).toUpperCase()} confirmado`;
			const confirmation = await vi.waitFor(
				() => {
					const email = sendMock.mock.calls
						.map(([sent]) => sent)
						.find(
							(sent) =>
								sent.to === customer.user.email && sent.subject === subject,
						);
					if (!email) throw new Error("E-mail de confirmação não enviado");
					return email;
				},
				{ timeout: 10_000 },
			);
			expect(confirmation.text).toContain(`Forma de pagamento: ${method}`);
		},
	);

	// O valor inválido pode vir no corpo do checkout ou ter sido salvo no carrinho
	it.each([
		{ origin: "enviada por nome", body: { payment_method: "Fiado" } },
		{
			origin: "enviada por ID",
			body: { payment_method: "00000000-0000-4000-8000-000000000000" },
		},
		{ origin: "salva no carrinho", body: {} },
	])(
		"forma inexistente $origin responde 400 e não cria a venda",
		async ({ body }) => {
			const buyer = await registerUser("CLIENTE");
			const target = await createProduct(seller.client, {
				stock: INITIAL_STOCK,
			});
			await buyer.client
				.post("/carrinho/itens")
				.send({ product_id: target.id, quantity: 2 });
			const saved = await buyer.client
				.post("/carrinho/pagamento")
				.send({ payment_method: "Fiado" });
			expect(saved.status).toBe(200);

			const response = await buyer.client
				.post("/vendas/checkout")
				.send({ delivery_type: "RETIRADA", ...body });

			expect(response.status).toBe(400);
			expect(JSON.stringify(response.body)).toContain(
				"Forma de pagamento inválida.",
			);

			const history = await buyer.client.get("/vendas/minhas-compras");
			expect(history.body).toHaveLength(0);
			const cart = await buyer.client.get("/carrinho");
			expect(cart.body.items).toHaveLength(1);
			const unchanged = await buyer.client.get(`/produtos/${target.id}`);
			expect(Number(unchanged.body.stock)).toBe(INITIAL_STOCK);
		},
	);
});
