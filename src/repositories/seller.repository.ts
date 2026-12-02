import { AppDataSource } from "@/config/database";
import { Seller } from "@/entities/Seller";

export const sellerRepository = AppDataSource.getRepository(Seller).extend({
	findByUserId(userId: string) {
		return this.findOne({
			where: { user_id: userId },
			relations: { user: true },
		});
	},

	/**
	 * Perfil público do vendedor (VER-71), só com os campos que podem sair na API.
	 * Seleção explícita, no mesmo padrão de `chatRepository.withParticipants()` (VER-108):
	 * nunca use `relations: { user: true }` nem `leftJoinAndSelect` no usuário aqui,
	 * pois isso devolveria CNPJ, e-mail, CPF, telefone e endereço completo.
	 */
	findPublicProfile(sellerId: string): Promise<Seller | null> {
		return this.createQueryBuilder("seller")
			.select([
				"seller.id",
				"seller.farm_name",
				"seller.description",
				"seller.created_at",
			])
			.innerJoin("seller.user", "user")
			.leftJoin("user.neighborhood", "neighborhood")
			.addSelect([
				"user.id",
				"user.name",
				"user.is_active",
				"user.neighborhood_name",
				"user.city",
				"user.state",
				"neighborhood.id",
				"neighborhood.name",
				"neighborhood.city",
			])
			.where("seller.id = :sellerId", { sellerId })
			.getOne();
	},
});
