import { z } from "zod";

// `:id` do perfil público é o `sellers.id` (o mesmo de `product.seller.id`), não o `user_id`
export const sellerPublicIdParamSchema = z.object({
	id: z.string().uuid("ID de vendedor inválido"),
});

export type SellerPublicIdParam = z.infer<typeof sellerPublicIdParamSchema>;
