import { randomUUID } from "node:crypto";
import { cpf } from "cpf-cnpj-validator";
import type { Response } from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createClient } from "./helpers/client";
import { type RegisteredUser, registerUser } from "./helpers/factories";

// VER-110: o JWT fica só no cookie HttpOnly e nunca aparece no corpo do login ou do cadastro

// Formato de um JWT: três partes em base64url separadas por ponto
const JWT_PATTERN = /^[\w-]+\.[\w-]+\.[\w-]+$/;

// Percorre o corpo inteiro e devolve o caminho de qualquer chave "token" ou valor com cara de JWT
function findTokenLeaks(value: unknown, path = "body"): string[] {
	if (Array.isArray(value)) {
		return value.flatMap((item, index) =>
			findTokenLeaks(item, `${path}[${index}]`),
		);
	}

	if (value !== null && typeof value === "object") {
		return Object.entries(value).flatMap(([key, child]) => {
			const childPath = `${path}.${key}`;
			const own = /token/i.test(key) ? [childPath] : [];
			return [...own, ...findTokenLeaks(child, childPath)];
		});
	}

	if (typeof value === "string" && JWT_PATTERN.test(value)) {
		return [path];
	}

	return [];
}

function authCookieOf(response: Response): string {
	const header = response.headers["set-cookie"];
	const cookies = Array.isArray(header) ? header : header ? [header] : [];
	const cookie = cookies.find((value) => value.startsWith("token="));
	if (!cookie) {
		throw new Error("Cookie de autenticação não foi gravado");
	}
	return cookie;
}

describe("JWT apenas no cookie HttpOnly (VER-110)", () => {
	let registered: RegisteredUser;

	beforeAll(async () => {
		registered = await registerUser("CLIENTE");
	});

	it("POST /auth/login devolve só o usuário, sem o JWT no corpo", async () => {
		const response = await createClient().post("/auth/login").send({
			email: registered.credentials.email,
			password: registered.credentials.password,
		});

		expect(response.status).toBe(200);
		expect(response.body).not.toHaveProperty("token");
		expect(findTokenLeaks(response.body)).toEqual([]);
		expect(response.body.user).toMatchObject({
			id: registered.user.id,
			email: registered.credentials.email,
		});
	});

	it("POST /auth/login grava o JWT no cookie HttpOnly", async () => {
		const response = await createClient().post("/auth/login").send({
			email: registered.credentials.email,
			password: registered.credentials.password,
		});

		const cookie = authCookieOf(response);
		const [, value] = cookie.split(";")[0].split("=");

		expect(value).toMatch(JWT_PATTERN);
		expect(cookie).toMatch(/;\s*HttpOnly/i);
		expect(cookie).toMatch(/;\s*SameSite=Lax/i);
	});

	it("POST /auth/register devolve só o usuário e grava o JWT no cookie HttpOnly", async () => {
		const suffix = randomUUID().slice(0, 8);
		const response = await createClient()
			.post("/auth/register")
			.send({
				name: `Teste cookie ${suffix}`,
				email: `cookie.${suffix}@teste.verdear.dev`,
				password: "senha-teste-123",
				cpf: cpf.generate(),
				role: "CLIENTE",
			});

		expect(response.status).toBe(201);
		expect(response.body).not.toHaveProperty("token");
		expect(findTokenLeaks(response.body)).toEqual([]);
		expect(response.body.user.email).toBe(`cookie.${suffix}@teste.verdear.dev`);
		expect(authCookieOf(response)).toMatch(/;\s*HttpOnly/i);
	});

	it("a sessão funciona só com o cookie, sem o token no cabeçalho", async () => {
		const client = createClient();
		await client.post("/auth/login").send({
			email: registered.credentials.email,
			password: registered.credentials.password,
		});

		const me = await client.get("/auth/me");

		expect(me.status).toBe(200);
		expect(me.body.id).toBe(registered.user.id);
		expect(findTokenLeaks(me.body)).toEqual([]);
	});

	it("sem o cookie a rota autenticada responde 401", async () => {
		const response = await createClient().get("/auth/me");

		expect(response.status).toBe(401);
	});
});
