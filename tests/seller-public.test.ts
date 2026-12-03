import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { sellerRepository, userRepository } from "@/repositories";
import { createClient } from "./helpers/client";
import {
	type CreatedProduct,
	createProduct,
	placeOrder,
	type RegisteredUser,
	registerUser,
} from "./helpers/factories";

// VER-71: perfil público do produtor em GET /vendedores/:id, sem dados pessoais

const SENSITIVE_KEYS = [
	"password",
	"cpf",
	"email",
	"phone",
	"cnpj",
	"address",
	"street",
	"number",
	"zip_code",
	"complement",
	"latitude",
	"longitude",
];

// Percorre a resposta inteira e devolve o caminho de cada chave sensível encontrada
function findSensitiveKeys(value: unknown, path = "body"): string[] {
	if (Array.isArray(value)) {
		return value.flatMap((item, index) =>
			findSensitiveKeys(item, `${path}[${index}]`),
		);
	}

	if (value !== null && typeof value === "object") {
		return Object.entries(value).flatMap(([key, child]) => {
			const childPath = `${path}.${key}`;
			const own = SENSITIVE_KEYS.includes(key) ? [childPath] : [];
			return [...own, ...findSensitiveKeys(child, childPath)];
		});
	}

	return [];
}

// O `:id` do perfil é o `sellers.id`, e não o `user_id` devolvido no cadastro
async function sellerIdOf(user: RegisteredUser): Promise<string> {
	const seller = await sellerRepository.findByUserId(user.user.id);
	if (!seller) {
		throw new Error("Perfil de vendedor não encontrado no teste");
	}
	return seller.id;
}

describe("GET /vendedores/:id (perfil público do produtor)", () => {
	const visitor = createClient();

	let seller: RegisteredUser;
	let sellerId: string;
	let available: CreatedProduct;
	let inactive: CreatedProduct;
	let outOfStock: CreatedProduct;
	let otherSellerProduct: CreatedProduct;

	beforeAll(async () => {
		seller = await registerUser("VENDEDOR");
		sellerId = await sellerIdOf(seller);

		available = await createProduct(seller.client, { stock: 10 });
		inactive = await createProduct(seller.client, { stock: 10 });
		outOfStock = await createProduct(seller.client, { stock: 0 });

		const toggled = await seller.client.patch(
			`/vendedor/produtos/${inactive.id}/toggle-ativo`,
		);
		expect(toggled.status).toBe(200);

		const otherSeller = await registerUser("VENDEDOR");
		otherSellerProduct = await createProduct(otherSeller.client);

		// Duas compras finalizadas e avaliadas (notas 5 e 4) e uma compra ainda aberta
		for (const rating of [5, 4]) {
			const customer = await registerUser("CLIENTE");
			const saleId = await placeOrder(
				customer.client,
				[{ productId: available.id, quantity: 1 }],
				"RETIRADA",
			);

			const finished = await seller.client
				.patch(`/vendedor/pedidos/${saleId}/status`)
				.send({ status: "FINALIZADA" });
			expect(finished.status).toBe(200);

			const review = await customer.client
				.post("/avaliacoes")
				.send({ sale_id: saleId, rating });
			expect(review.status).toBe(201);
		}

		const openCustomer = await registerUser("CLIENTE");
		await placeOrder(
			openCustomer.client,
			[{ productId: available.id, quantity: 1 }],
			"RETIRADA",
		);
	});

	it("responde 200 sem autenticação, com os campos públicos", async () => {
		const response = await visitor.get(`/vendedores/${sellerId}`);

		expect(response.status).toBe(200);
		expect(response.body).toMatchObject({
			id: sellerId,
			name: seller.credentials.name,
			farm_name: expect.stringMatching(/^Fazenda /),
			description: "Produtor criado pelos testes automatizados",
			member_since: expect.any(String),
			location: {
				neighborhood: null,
				city: "Cornélio Procópio",
				state: "PR",
			},
		});
		expect(Number.isNaN(Date.parse(response.body.member_since))).toBe(false);
	});

	it("não devolve nenhum dado pessoal ou credencial em toda a resposta", async () => {
		const response = await visitor.get(`/vendedores/${sellerId}`);

		expect(response.status).toBe(200);
		expect(findSensitiveKeys(response.body)).toEqual([]);
		expect(response.body).not.toHaveProperty("user");
		expect(response.body).not.toHaveProperty("user_id");
	});

	it("lista só os produtos ativos e com estoque do próprio vendedor", async () => {
		const response = await visitor.get(`/vendedores/${sellerId}`);
		const ids = response.body.products.map((p: { id: string }) => p.id);

		expect(ids).toEqual([available.id]);
		expect(ids).not.toContain(inactive.id);
		expect(ids).not.toContain(outOfStock.id);
		expect(ids).not.toContain(otherSellerProduct.id);
		expect(response.body.products[0]).toMatchObject({
			id: available.id,
			is_active: true,
			category: expect.any(Object),
			measurement_unit: expect.any(Object),
			average_rating: 4.5,
			review_count: 2,
		});
		expect(response.body.products[0]).not.toHaveProperty("seller");
	});

	it("calcula a reputação e conta só as vendas finalizadas", async () => {
		const response = await visitor.get(`/vendedores/${sellerId}`);

		expect(response.body.rating).toEqual({ average: 4.5, count: 2 });
		expect(response.body.total_sales).toBe(2);
	});

	it("vendedor sem produtos nem avaliações devolve listas e métricas zeradas", async () => {
		const newSeller = await registerUser("VENDEDOR");
		const newSellerId = await sellerIdOf(newSeller);

		const response = await visitor.get(`/vendedores/${newSellerId}`);

		expect(response.status).toBe(200);
		expect(response.body.products).toEqual([]);
		expect(response.body.rating).toEqual({ average: 0, count: 0 });
		expect(response.body.total_sales).toBe(0);
	});

	it("responde 404 para vendedor com a conta desativada", async () => {
		const disabled = await registerUser("VENDEDOR");
		const disabledSellerId = await sellerIdOf(disabled);
		await userRepository.update(disabled.user.id, { is_active: false });

		const response = await visitor.get(`/vendedores/${disabledSellerId}`);

		expect(response.status).toBe(404);
		expect(response.body.message).toBe("Vendedor não encontrado.");
	});

	it("responde 404 para vendedor inexistente", async () => {
		const response = await visitor.get(`/vendedores/${randomUUID()}`);

		expect(response.status).toBe(404);
		expect(response.body.message).toBe("Vendedor não encontrado.");
	});

	it("não aceita o user_id no lugar do id do vendedor", async () => {
		const response = await visitor.get(`/vendedores/${seller.user.id}`);

		expect(response.status).toBe(404);
	});

	it("responde 400 quando o id não é um UUID", async () => {
		const response = await visitor.get("/vendedores/nao-e-uuid");

		expect(response.status).toBe(400);
		expect(response.body.errors).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ message: "ID de vendedor inválido" }),
			]),
		);
	});
});
