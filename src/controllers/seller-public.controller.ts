import type { NextFunction, Request, Response } from "express";
import { sellerPublicIdParamSchema } from "@/schemas/seller-public.schema";
import { sellerPublicService } from "@/services/seller-public.service";

export class SellerPublicController {
	/**
	 * GET /vendedores/:id
	 * Perfil público do produtor (sem autenticação).
	 */
	async getProfile(req: Request, res: Response, next: NextFunction) {
		try {
			const { id } = sellerPublicIdParamSchema.parse(req.params);
			const profile = await sellerPublicService.getProfile(id);
			return res.status(200).json(profile);
		} catch (error) {
			next(error);
		}
	}
}
