import { AppDataSource } from "@/config/database";
import { Review } from "@/entities/Review";
import { SaleProduct } from "@/entities/SaleProduct";

export interface ProductRatingStats {
	average_rating: number;
	review_count: number;
}

export interface SellerRatingStats {
	average: number;
	count: number;
}

export const reviewRepository = AppDataSource.getRepository(Review).extend({
	/**
	 * Média e quantidade de avaliações do vendedor (VER-71), sobre as mesmas vendas
	 * listadas por `findBySellerId`. O filtro por subconsulta conta cada avaliação uma
	 * única vez, mesmo quando a venda tem vários produtos do vendedor.
	 */
	async getSellerRatingStats(sellerId: string): Promise<SellerRatingStats> {
		const result = await this.createQueryBuilder("review")
			.where((qb) => {
				const subQuery = qb
					.subQuery()
					.select("item.sale_id")
					.from(SaleProduct, "item")
					.innerJoin("item.product", "product")
					.where("product.seller_id = :sellerId")
					.getQuery();
				return `review.sale_id IN ${subQuery}`;
			})
			.setParameter("sellerId", sellerId)
			.select("AVG(review.rating)", "average")
			.addSelect("COUNT(review.id)", "count")
			.getRawOne();

		return {
			average: result?.average ? Number(Number(result.average).toFixed(1)) : 0,
			count: Number(result?.count || 0),
		};
	},

	async getProductRatingStats(productId: string): Promise<ProductRatingStats> {
		const result = await this.createQueryBuilder("review")
			.innerJoin("review.sale", "sale")
			.innerJoin("sale.items", "item", "item.product_id = :productId", {
				productId,
			})
			.select("AVG(review.rating)", "average")
			.addSelect("COUNT(DISTINCT review.id)", "count")
			.getRawOne();

		return {
			average_rating: result?.average
				? Number(Number(result.average).toFixed(1))
				: 0,
			review_count: Number(result?.count || 0),
		};
	},

	async getProductsRatingStats(
		productIds: string[],
	): Promise<Map<string, ProductRatingStats>> {
		if (productIds.length === 0) return new Map();

		const results = await this.createQueryBuilder("review")
			.innerJoin("review.sale", "sale")
			.innerJoin("sale.items", "item", "item.product_id IN (:...productIds)", {
				productIds,
			})
			.select("item.product_id", "product_id")
			.addSelect("AVG(review.rating)", "average")
			.addSelect("COUNT(DISTINCT review.id)", "count")
			.groupBy("item.product_id")
			.getRawMany();

		const map = new Map<string, ProductRatingStats>();
		for (const row of results) {
			map.set(row.product_id, {
				average_rating: row.average
					? Number(Number(row.average).toFixed(1))
					: 0,
				review_count: Number(row.count || 0),
			});
		}
		return map;
	},

	// Usada para impedir duplicidade de avaliação por venda (RN-36)
	findBySaleId(saleId: string): Promise<Review | null> {
		return this.findOne({ where: { sale_id: saleId } });
	},

	findBySellerId(sellerId: string): Promise<Review[]> {
		return this.createQueryBuilder("review")
			.innerJoin("review.sale", "sale")
			.leftJoinAndSelect("review.customer", "customer")
			.where((qb) => {
				const subQuery = qb
					.subQuery()
					.select("item.sale_id")
					.from(SaleProduct, "item")
					.innerJoin("item.product", "product")
					.where("product.seller_id = :sellerId")
					.getQuery();
				return `sale.id IN ${subQuery}`;
			})
			.setParameter("sellerId", sellerId)
			.orderBy("review.created_at", "DESC")
			.getMany();
	},

	findByProductId(productId: string): Promise<Review[]> {
		return this.createQueryBuilder("review")
			.innerJoin("review.sale", "sale")
			.leftJoinAndSelect("review.customer", "customer")
			.where((qb) => {
				const subQuery = qb
					.subQuery()
					.select("item.sale_id")
					.from(SaleProduct, "item")
					.where("item.product_id = :productId")
					.getQuery();
				return `sale.id IN ${subQuery}`;
			})
			.setParameter("productId", productId)
			.orderBy("review.created_at", "DESC")
			.getMany();
	},
});
