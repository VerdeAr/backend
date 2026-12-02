import { type EntityManager, IsNull } from "typeorm";
import { AppDataSource } from "@/config/database";
import { PasswordResetToken } from "@/entities/PasswordResetToken";

export interface NewPasswordResetToken {
	userId: string;
	tokenHash: string;
	expiresAt: Date;
}

/**
 * Acesso à tabela `password_reset_tokens` (VER-120). Os métodos aceitam o `EntityManager`
 * da transação em andamento; sem ele, usam a conexão padrão.
 * As datas de comparação vêm sempre do Node, para não depender do relógio do banco.
 */
export const passwordResetTokenRepository = AppDataSource.getRepository(
	PasswordResetToken,
).extend({
	// Encerra os tokens ainda abertos do usuário: só o mais novo pode valer
	async invalidateOpenByUser(
		userId: string,
		now: Date,
		manager: EntityManager = AppDataSource.manager,
	): Promise<void> {
		await manager.update(
			PasswordResetToken,
			{ user_id: userId, used_at: IsNull() },
			{ used_at: now },
		);
	},

	async createToken(
		data: NewPasswordResetToken,
		manager: EntityManager = AppDataSource.manager,
	): Promise<PasswordResetToken> {
		const token = manager.create(PasswordResetToken, {
			user_id: data.userId,
			token_hash: data.tokenHash,
			expires_at: data.expiresAt,
			used_at: null,
		});
		return manager.save(token);
	},

	/**
	 * Marca o token como usado e devolve o dono, só se ele existir, ainda não tiver sido
	 * usado e estiver no prazo. A condição fica no próprio UPDATE: entre dois pedidos
	 * simultâneos com o mesmo token, só um consegue consumi-lo.
	 */
	async consume(
		tokenHash: string,
		now: Date,
		manager: EntityManager = AppDataSource.manager,
	): Promise<string | null> {
		const result = await manager
			.createQueryBuilder()
			.update(PasswordResetToken)
			.set({ used_at: now })
			.where("token_hash = :tokenHash", { tokenHash })
			.andWhere("used_at IS NULL")
			.andWhere("expires_at > :now", { now })
			.returning(["user_id"])
			.execute();

		const rows: Array<{ user_id: string }> = result.raw;
		return rows[0]?.user_id ?? null;
	},
});
