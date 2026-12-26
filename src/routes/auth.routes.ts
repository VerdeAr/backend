import process from "node:process";
import { type Request, Router } from "express";
import { AuthController } from "@/controllers/auth.controller";
import { ensureAuthenticated } from "@/middlewares/auth.middleware";
import { cacheControl } from "@/middlewares/cache.middleware";
import { rateLimit } from "@/middlewares/rate-limit.middleware";
import { validate } from "@/middlewares/validation.middleware";
import {
	forgotPasswordSchema,
	loginSchema,
	registerSchema,
	resetPasswordSchema,
} from "@/schemas/auth.schema";

const authRoutes = Router();
const controller = new AuthController();

// Cada cadastro envia um e-mail de boas-vindas (VER-83): o limite por IP impede o uso do
// cadastro para disparar e-mails a endereços de terceiros e protege a cota do Resend
authRoutes.post(
	"/register",
	rateLimit({
		windowMs: 60 * 60_000,
		max: Number(process.env.REGISTER_RATE_LIMIT) || 10,
		message:
			"Muitos cadastros feitos a partir desta rede. Aguarde e tente novamente mais tarde.",
	}),
	validate(registerSchema),
	controller.register,
);
authRoutes.post("/login", validate(loginSchema), controller.login);
authRoutes.post("/logout", controller.logout);

// Chave do limite por e-mail no pedido do link (VER-126). Roda depois do validate, então o
// corpo já é válido; o e-mail vai sem espaços e em minúsculas para variações contarem juntas
const forgotPasswordEmailKey = (req: Request) => {
	const { email } = forgotPasswordSchema.parse(req.body);
	return `email:${email.trim().toLowerCase()}`;
};

// Recuperação de senha (VER-120): rotas públicas com limite por IP. O pedido do link
// dispara e-mail, então o limite também impede o envio em massa a endereços de terceiros.
// O pedido do link também tem limite por e-mail (VER-126), que vale exista a conta ou não
// (não revela cadastro) e segura pedidos para um mesmo endereço vindos de IPs diferentes
authRoutes.post(
	"/forgot-password",
	rateLimit({
		windowMs: 60 * 60_000,
		max: Number(process.env.FORGOT_PASSWORD_RATE_LIMIT) || 5,
		message:
			"Muitos pedidos de recuperação feitos a partir desta rede. Aguarde e tente novamente mais tarde.",
	}),
	validate(forgotPasswordSchema),
	rateLimit({
		windowMs: 60 * 60_000,
		max: Number(process.env.FORGOT_PASSWORD_EMAIL_RATE_LIMIT) || 3,
		message:
			"Muitos pedidos de recuperação para este e-mail. Aguarde e tente novamente mais tarde.",
		keyGenerator: forgotPasswordEmailKey,
	}),
	controller.forgotPassword,
);
authRoutes.post(
	"/reset-password",
	rateLimit({
		windowMs: 15 * 60_000,
		max: Number(process.env.RESET_PASSWORD_RATE_LIMIT) || 10,
		message:
			"Muitas tentativas de redefinição a partir desta rede. Aguarde e tente novamente mais tarde.",
	}),
	validate(resetPasswordSchema),
	controller.resetPassword,
);
authRoutes.get(
	"/me",
	ensureAuthenticated,
	cacheControl("private, no-cache"),
	controller.me,
);

export { authRoutes };
