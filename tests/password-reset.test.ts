import { createHash, randomUUID } from "node:crypto";
import {
	afterAll,
	afterEach,
	beforeAll,
	describe,
	expect,
	it,
	type MockInstance,
	vi,
} from "vitest";
import { passwordResetTokenRepository, userRepository } from "@/repositories";
import { type EmailMessage, emailService } from "@/services/email.service";
import { createClient } from "./helpers/client";
import { type RegisteredUser, registerUser } from "./helpers/factories";

// VER-120: recuperação de senha por e-mail com token de uso único. Nenhum e-mail sai nos
// testes (sem RESEND_API_KEY); o link é lido do `emailService.dispatch` espionado.

const APP_URL = "https://app.verdear.test";
const FORGOT_MESSAGE =
	"Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.";
const INVALID_LINK_MESSAGE =
	"Link inválido ou expirado. Solicite uma nova recuperação.";
const NEW_PASSWORD = "nova-senha-456";

type DispatchSpy = MockInstance<typeof emailService.dispatch>;

function sha256(value: string): string {
	return createHash("sha256").update(value).digest("hex");
}

function forgot(email: string) {
	return createClient().post("/auth/forgot-password").send({ email });
}

function reset(token: string, password = NEW_PASSWORD, confirm = password) {
	return createClient()
		.post("/auth/reset-password")
		.send({ token, new_password: password, confirm_password: confirm });
}

function login(email: string, password: string) {
	return createClient().post("/auth/login").send({ email, password });
}

describe("recuperação de senha (VER-120)", () => {
	let dispatchSpy: DispatchSpy;
	let consoleError: MockInstance<typeof console.error>;
	const previousAppUrl = process.env.APP_URL;

	// Pede a recuperação e devolve o token lido do link enviado por e-mail
	async function requestToken(email: string): Promise<string> {
		dispatchSpy.mockClear();
		const response = await forgot(email);
		expect(response.status).toBe(200);

		const message: EmailMessage | undefined = dispatchSpy.mock.calls[0]?.[1];
		const match = message?.text.match(/redefinir-senha\?token=([0-9a-f]+)/);
		if (!match) throw new Error("O e-mail de recuperação não trouxe o link");
		return match[1];
	}

	beforeAll(() => {
		process.env.APP_URL = APP_URL;
		dispatchSpy = vi.spyOn(emailService, "dispatch");
		consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
	});

	afterEach(() => {
		process.env.APP_URL = APP_URL;
	});

	afterAll(() => {
		dispatchSpy.mockRestore();
		consoleError.mockRestore();
		if (previousAppUrl === undefined) delete process.env.APP_URL;
		else process.env.APP_URL = previousAppUrl;
	});

	describe("POST /auth/forgot-password", () => {
		let user: RegisteredUser;

		beforeAll(async () => {
			user = await registerUser("CLIENTE");
		});

		it("e-mail cadastrado: responde a mensagem padrão e envia o link", async () => {
			dispatchSpy.mockClear();
			const response = await forgot(user.credentials.email);

			expect(response.status).toBe(200);
			expect(response.body).toEqual({ success: true, message: FORGOT_MESSAGE });
			expect(dispatchSpy).toHaveBeenCalledTimes(1);

			const [event, message, context] = dispatchSpy.mock.calls[0];
			expect(event).toBe("recuperacao-senha");
			expect(message.to).toBe(user.credentials.email);
			expect(message.subject).toBe("Redefina a sua senha do VerdeAr");
			expect(message.text).toMatch(
				new RegExp(`${APP_URL}/redefinir-senha\\?token=[0-9a-f]{64}`),
			);
			expect(message.text).toContain("30 minutos");
			expect(message.text).toContain("ignore este e-mail");
			expect(message.html).toContain(user.credentials.name);
			expect(context).toEqual({ userId: user.user.id });
		});

		it("e-mail não cadastrado: mesma resposta e nenhum envio", async () => {
			dispatchSpy.mockClear();
			const response = await forgot(
				`ninguem.${randomUUID()}@teste.verdear.dev`,
			);

			expect(response.status).toBe(200);
			expect(response.body).toEqual({ success: true, message: FORGOT_MESSAGE });
			expect(dispatchSpy).not.toHaveBeenCalled();
		});

		it("a resposta nunca traz o token", async () => {
			const response = await forgot(user.credentials.email);

			expect(JSON.stringify(response.body)).not.toMatch(/token/i);
			expect(response.headers["set-cookie"]).toBeUndefined();
		});

		it("o banco guarda só o hash SHA-256 do token, com validade de 30 minutos", async () => {
			const before = Date.now();
			const token = await requestToken(user.credentials.email);

			const stored = await passwordResetTokenRepository.findOne({
				where: { token_hash: sha256(token) },
			});
			const plain = await passwordResetTokenRepository.findOne({
				where: { token_hash: token },
			});

			expect(stored).not.toBeNull();
			expect(plain).toBeNull();
			expect(stored?.user_id).toBe(user.user.id);
			expect(stored?.used_at).toBeNull();

			const validityMs = (stored?.expires_at.getTime() ?? 0) - before;
			expect(validityMs).toBeGreaterThan(29 * 60_000);
			expect(validityMs).toBeLessThanOrEqual(31 * 60_000);
		});

		it("conta desativada: mesma resposta e nenhum envio", async () => {
			const disabled = await registerUser("CLIENTE");
			await userRepository.update(disabled.user.id, { is_active: false });

			dispatchSpy.mockClear();
			const response = await forgot(disabled.credentials.email);

			expect(response.status).toBe(200);
			expect(response.body.message).toBe(FORGOT_MESSAGE);
			expect(dispatchSpy).not.toHaveBeenCalled();
		});

		it("sem APP_URL: não cria token, não envia e registra o erro sem dados sensíveis", async () => {
			const noUrl = await registerUser("CLIENTE");
			delete process.env.APP_URL;
			dispatchSpy.mockClear();
			consoleError.mockClear();

			const response = await forgot(noUrl.credentials.email);
			const tokens = await passwordResetTokenRepository.count({
				where: { user_id: noUrl.user.id },
			});

			expect(response.status).toBe(200);
			expect(response.body.message).toBe(FORGOT_MESSAGE);
			expect(dispatchSpy).not.toHaveBeenCalled();
			expect(tokens).toBe(0);

			const logged = JSON.stringify(consoleError.mock.calls);
			expect(logged).toContain("APP_URL");
			expect(logged).not.toContain(noUrl.credentials.email);
		});

		it("e-mail em formato inválido responde 400", async () => {
			const response = await forgot("nao-e-email");

			expect(response.status).toBe(400);
		});
	});

	describe("POST /auth/reset-password", () => {
		it("troca a senha: a nova entra, a antiga é recusada e não há login automático", async () => {
			const user = await registerUser("CLIENTE");
			const token = await requestToken(user.credentials.email);

			const response = await reset(token);

			expect(response.status).toBe(200);
			expect(response.body).toEqual({
				success: true,
				message: "Senha redefinida com sucesso. Faça login com a nova senha.",
			});
			expect(response.headers["set-cookie"]).toBeUndefined();

			const withNew = await login(user.credentials.email, NEW_PASSWORD);
			const withOld = await login(
				user.credentials.email,
				user.credentials.password,
			);
			expect(withNew.status).toBe(200);
			expect(withOld.status).toBe(401);
		});

		it("o mesmo token não vale duas vezes", async () => {
			const user = await registerUser("CLIENTE");
			const token = await requestToken(user.credentials.email);

			const first = await reset(token);
			const second = await reset(token, "outra-senha-789");

			expect(first.status).toBe(200);
			expect(second.status).toBe(400);
			expect(second.body.message).toBe(INVALID_LINK_MESSAGE);

			const login789 = await login(user.credentials.email, "outra-senha-789");
			expect(login789.status).toBe(401);
		});

		it("pedidos simultâneos com o mesmo token: só um é aceito", async () => {
			const user = await registerUser("CLIENTE");
			const token = await requestToken(user.credentials.email);

			const results = await Promise.all([
				reset(token, "paralela-senha-1"),
				reset(token, "paralela-senha-2"),
				reset(token, "paralela-senha-3"),
			]);
			const statuses = results.map((r) => r.status).sort();

			expect(statuses).toEqual([200, 400, 400]);
		});

		it("token inexistente responde 400 com a mensagem de link inválido", async () => {
			const response = await reset("a".repeat(64));

			expect(response.status).toBe(400);
			expect(response.body.message).toBe(INVALID_LINK_MESSAGE);
		});

		it("token expirado responde 400 e mantém a senha antiga", async () => {
			const user = await registerUser("CLIENTE");
			const token = await requestToken(user.credentials.email);
			await passwordResetTokenRepository.update(
				{ token_hash: sha256(token) },
				{ expires_at: new Date(Date.now() - 60_000) },
			);

			const response = await reset(token);

			expect(response.status).toBe(400);
			expect(response.body.message).toBe(INVALID_LINK_MESSAGE);
			const withOld = await login(
				user.credentials.email,
				user.credentials.password,
			);
			expect(withOld.status).toBe(200);
		});

		it("um pedido mais novo invalida o link anterior", async () => {
			const user = await registerUser("CLIENTE");
			const older = await requestToken(user.credentials.email);
			const newer = await requestToken(user.credentials.email);

			const withOlder = await reset(older);
			const withNewer = await reset(newer);

			expect(withOlder.status).toBe(400);
			expect(withOlder.body.message).toBe(INVALID_LINK_MESSAGE);
			expect(withNewer.status).toBe(200);
		});

		it("senha curta ou confirmação diferente respondem 400 sem gastar o token", async () => {
			const user = await registerUser("CLIENTE");
			const token = await requestToken(user.credentials.email);

			const short = await reset(token, "123");
			const mismatch = await reset(token, NEW_PASSWORD, "outra-coisa-1");

			expect(short.status).toBe(400);
			expect(short.body.errors).toEqual(
				expect.arrayContaining([
					expect.objectContaining({ field: "new_password" }),
				]),
			);
			expect(mismatch.status).toBe(400);
			expect(mismatch.body.errors).toEqual(
				expect.arrayContaining([
					expect.objectContaining({ field: "confirm_password" }),
				]),
			);

			const valid = await reset(token);
			expect(valid.status).toBe(200);
		});

		it("nenhum log traz o token ou a senha", async () => {
			const user = await registerUser("CLIENTE");
			consoleError.mockClear();
			const token = await requestToken(user.credentials.email);
			await reset(token);
			await reset(token);

			const logged = JSON.stringify(consoleError.mock.calls);
			expect(logged).not.toContain(token);
			expect(logged).not.toContain(NEW_PASSWORD);
		});
	});

	// VER-126: o pedido do link também tem limite por e-mail (10 nos testes, tests/setup/env.ts).
	// Fica antes do limite por IP, que recusaria todos os pedidos seguintes deste arquivo
	describe("limite por e-mail", () => {
		it("POST /auth/forgot-password responde 429 depois do limite do mesmo e-mail", async () => {
			const limit = Number(process.env.FORGOT_PASSWORD_EMAIL_RATE_LIMIT);
			const email = `limite.email.${randomUUID()}@teste.verdear.dev`;

			for (let i = 0; i < limit; i++) {
				const response = await forgot(email);
				expect(response.status).toBe(200);
			}

			// Maiúsculas no e-mail contam no mesmo limite
			const blocked = await forgot(email.toUpperCase());

			expect(blocked.status).toBe(429);
			expect(blocked.headers["retry-after"]).toBeDefined();
			expect(blocked.body).toEqual({
				success: false,
				message:
					"Muitos pedidos de recuperação para este e-mail. Aguarde e tente novamente mais tarde.",
			});

			// Outro e-mail, do mesmo IP, segue liberado
			const other = await forgot(`outro.${randomUUID()}@teste.verdear.dev`);
			expect(other.status).toBe(200);
		});
	});

	// Por último: depois do limite, os demais pedidos do mesmo IP também seriam recusados
	describe("limite por IP", () => {
		it("POST /auth/reset-password acima do limite responde 429", async () => {
			let response = await reset("b".repeat(64));
			for (let i = 0; i < 40 && response.status !== 429; i++) {
				response = await reset("b".repeat(64));
			}

			expect(response.status).toBe(429);
			expect(response.headers["retry-after"]).toBeDefined();
		});

		it("POST /auth/forgot-password acima do limite responde 429", async () => {
			// Um e-mail novo por pedido, para o limite alcançado ser o do IP, não o do e-mail
			const nextEmail = () => `limite.${randomUUID()}@teste.verdear.dev`;
			let response = await forgot(nextEmail());
			for (let i = 0; i < 40 && response.status !== 429; i++) {
				response = await forgot(nextEmail());
			}

			expect(response.status).toBe(429);
			expect(response.headers["retry-after"]).toBeDefined();
			expect(response.body.message).toBe(
				"Muitos pedidos de recuperação feitos a partir desta rede. Aguarde e tente novamente mais tarde.",
			);
		});
	});
});
