import { AppError } from "@/errors/AppError";
import {
	productRepository,
	reviewRepository,
	saleRepository,
	sellerRepository,
} from "@/repositories";

export class SellerPublicService {
	/**
	 * Perfil público do produtor (VER-71, RF-17). Devolve só dados públicos:
	 * nada de e-mail, CPF, telefone, CNPJ, endereço completo ou senha.
	 */
	async getProfile(sellerId: string) {
		const seller = await sellerRepository.findPublicProfile(sellerId);

		// Conta desativada responde como inexistente, sem revelar que o vendedor existe
		if (!seller?.user.is_active) {
			throw new AppError("Vendedor não encontrado.", 404);
		}

		const [rating, totalSales, products] = await Promise.all([
			reviewRepository.getSellerRatingStats(seller.id),
			saleRepository.countFinalizedBySellerId(seller.id),
			productRepository.findPublicBySeller(seller.id),
		]);

		const statsMap = await reviewRepository.getProductsRatingStats(
			products.map((product) => product.id),
		);

		const { user } = seller;

		return {
			id: seller.id,
			name: user.name,
			farm_name: seller.farm_name,
			description: seller.description,
			member_since: seller.created_at,
			// Localização geral: o endereço estruturado (VER-63) vale; o bairro cadastrado é o fallback legado
			location: {
				neighborhood: user.neighborhood_name ?? user.neighborhood?.name ?? null,
				city: user.city ?? user.neighborhood?.city ?? null,
				state: user.state,
			},
			rating,
			total_sales: totalSales,
			products: products.map((product) => ({
				...product,
				...(statsMap.get(product.id) ?? {
					average_rating: 0,
					review_count: 0,
				}),
			})),
		};
	}
}

export const sellerPublicService = new SellerPublicService();
