import type { NextFunction, Request, Response } from "express";
import { AuthService } from "@/services/auth.service";
import {
	FORGOT_PASSWORD_MESSAGE,
	PASSWORD_RESET_SUCCESS_MESSAGE,
	passwordResetService,
} from "@/services/password-reset.service";

const authService = new AuthService();

const TOKEN_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function setAuthCookie(res: Response, token: string) {
	res.cookie("token", token, {
		httpOnly: true,
		secure: process.env.NODE_ENV === "production",
		sameSite: "lax",
		maxAge: TOKEN_COOKIE_MAX_AGE_MS,
	});
}

export class AuthController {
	async register(req: Request, res: Response, next: NextFunction) {
		try {
			const { token, user } = await authService.register(req.body);
			setAuthCookie(res, token);
			// O JWT fica só no cookie HttpOnly; nunca vai no corpo (VER-110)
			return res.status(201).json({ user });
		} catch (error) {
			next(error);
		}
	}

	async login(req: Request, res: Response, next: NextFunction) {
		try {
			const { token, user } = await authService.login(req.body);
			setAuthCookie(res, token);
			// O JWT fica só no cookie HttpOnly; nunca vai no corpo (VER-110)
			return res.status(200).json({ user });
		} catch (error) {
			next(error);
		}
	}

	async me(req: Request, res: Response, next: NextFunction) {
		try {
			const result = await authService.getProfile(req.user!.id);
			return res.status(200).json(result);
		} catch (error) {
			next(error);
		}
	}

	async logout(_req: Request, res: Response, next: NextFunction) {
		try {
			res.clearCookie("token");
			return res.status(200).json({
				success: true,
				message: "Logout realizado com sucesso.",
			});
		} catch (error) {
			next(error);
		}
	}

	/**
	 * POST /auth/forgot-password (VER-120)
	 * Sempre 200 com a mesma mensagem, exista a conta ou não. O corpo já vem validado pelo Zod.
	 */
	async forgotPassword(req: Request, res: Response, next: NextFunction) {
		try {
			await passwordResetService.requestReset(req.body);
			return res.status(200).json({
				success: true,
				message: FORGOT_PASSWORD_MESSAGE,
			});
		} catch (error) {
			next(error);
		}
	}

	/**
	 * POST /auth/reset-password (VER-120)
	 * Troca a senha com o token do e-mail. Não faz login automático.
	 */
	async resetPassword(req: Request, res: Response, next: NextFunction) {
		try {
			await passwordResetService.resetPassword(req.body);
			return res.status(200).json({
				success: true,
				message: PASSWORD_RESET_SUCCESS_MESSAGE,
			});
		} catch (error) {
			next(error);
		}
	}
}
