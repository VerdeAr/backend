import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import { AppDataSource } from "@/config/database";
import { appUrl } from "@/emails/layout";
import { passwordResetEmail } from "@/emails/templates/password-reset";
import { User } from "@/entities/User";
import { AppError } from "@/errors/AppError";
import { passwordResetTokenRepository } from "@/repositories/password-reset-token.repository";
import { userRepository } from "@/repositories/user.repository";
import type {
	ForgotPasswordInput,
	ResetPasswordInput,
} from "@/schemas/auth.schema";
import { emailService } from "@/services/email.service";

// Validade do link de recuperação
export const PASSWORD_RESET_VALIDITY_MINUTES = 30;

// Mesma resposta exista a conta ou não, para não revelar quais e-mails estão cadastrados
export const FORGOT_PASSWORD_MESSAGE =
	"Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.";

export const INVALID_RESET_LINK_MESSAGE =
	"Link inválido ou expirado. Solicite uma nova recuperação.";

export const PASSWORD_RESET_SUCCESS_MESSAGE =
	"Senha redefinida com sucesso. Faça login com a nova senha.";

const RESET_PATH = "/redefinir-senha";

// Só o hash vai para o banco: quem lê a tabela não consegue montar o link
export function hashResetToken(token: string): string {
	return createHash("sha256").update(token).digest("hex");
}

/**
 * Recuperação de senha por e-mail (VER-120). O token, o link e a senha nunca vão para
 * log nem para a resposta da API.
 */
export class PasswordResetService {
	async requestReset(data: ForgotPasswordInput): Promise<void> {
		const user = await userRepository.findByEmail(data.email);

		// Conta inexistente ou desativada: nada acontece, e a resposta é a mesma
		if (!user?.is_active) return;

		// Sem APP_URL não há como montar o link: não cria token nem envia o e-mail
		if (!appUrl(RESET_PATH)) {
			console.error(
				`[Recuperação de senha] APP_URL não configurada: o link não foi enviado (userId=${user.id}).`,
			);
			return;
		}

		const token = randomBytes(32).toString("hex");
		const resetUrl = appUrl(`${RESET_PATH}?token=${token}`);
		if (!resetUrl) return;

		const now = new Date();
		const expiresAt = new Date(
			now.getTime() + PASSWORD_RESET_VALIDITY_MINUTES * 60_000,
		);

		// Um pedido novo encerra os links anteriores do usuário
		await AppDataSource.transaction(async (manager) => {
			await passwordResetTokenRepository.invalidateOpenByUser(
				user.id,
				now,
				manager,
			);
			await passwordResetTokenRepository.createToken(
				{ userId: user.id, tokenHash: hashResetToken(token), expiresAt },
				manager,
			);
		});

		// Depois do commit e sem esperar o Resend (falhas ficam no log, sem o link)
		emailService.dispatch(
			"recuperacao-senha",
			{
				to: user.email,
				...passwordResetEmail({
					name: user.name,
					resetUrl,
					validityMinutes: PASSWORD_RESET_VALIDITY_MINUTES,
				}),
			},
			{ userId: user.id },
		);
	}

	async resetPassword(data: ResetPasswordInput): Promise<void> {
		// O bcrypt fica fora da transação para não segurar a conexão durante o cálculo
		const passwordHash = await bcrypt.hash(data.new_password, 10);
		const now = new Date();

		await AppDataSource.transaction(async (manager) => {
			const userId = await passwordResetTokenRepository.consume(
				hashResetToken(data.token),
				now,
				manager,
			);

			// Inexistente, expirado ou já usado: mesma mensagem nos três casos
			if (!userId) {
				throw new AppError(INVALID_RESET_LINK_MESSAGE, 400);
			}

			await manager.update(User, { id: userId }, { password: passwordHash });
			await passwordResetTokenRepository.invalidateOpenByUser(
				userId,
				now,
				manager,
			);
		});
	}
}

export const passwordResetService = new PasswordResetService();
