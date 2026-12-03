import { Router } from "express";
import { authRoutes } from "./auth.routes";
import { cartRoutes } from "./cart.routes";
import { categoryRoutes } from "./category.routes";
import { chatRoutes } from "./chat.routes";
import { healthRoutes } from "./health.routes";
import { measurementUnitRoutes } from "./measurement-unit.routes";
import { neighborhoodRoutes } from "./neighborhood.routes";
import { personRoutes } from "./person.routes";
import { productRoutes } from "./product.routes";
import { reviewRoutes } from "./review.routes";
import { saleRoutes } from "./sale.routes";
import { sellerOrderRoutes } from "./seller-order.routes";
import { sellerProductRoutes } from "./seller-product.routes";
import { sellerPublicRoutes } from "./seller-public.routes";
import { shippingRoutes } from "./shipping.routes";
import { uploadRoutes } from "./upload.routes";

const router = Router();

router.use(healthRoutes);
router.use("/auth", authRoutes);
router.use("/pessoa", personRoutes);
router.use("/bairros", neighborhoodRoutes);
router.use("/produtos", productRoutes);
router.use("/categorias", categoryRoutes);
router.use("/unidades-medida", measurementUnitRoutes);
router.use("/vendedor/produtos", sellerProductRoutes);
router.use("/vendedor/pedidos", sellerOrderRoutes);
router.use("/vendedores", sellerPublicRoutes);
router.use("/carrinho", cartRoutes);
router.use("/vendas", saleRoutes);
router.use("/avaliacoes", reviewRoutes);
router.use("/chats", chatRoutes);
router.use("/frete", shippingRoutes);
router.use("/upload", uploadRoutes);

export { router };
