import { Router } from "express";
import { SellerPublicController } from "@/controllers/seller-public.controller";
import { cacheControl } from "@/middlewares/cache.middleware";

const sellerPublicRoutes = Router();
const sellerPublicController = new SellerPublicController();

// Rota pública: sem ensureAuthenticated (o singular /vendedor/... é do painel autenticado)
sellerPublicRoutes.get(
	"/:id",
	cacheControl("no-cache"),
	sellerPublicController.getProfile,
);

export { sellerPublicRoutes };
