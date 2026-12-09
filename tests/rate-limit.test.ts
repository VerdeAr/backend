import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { rateLimit } from "@/middlewares/rate-limit.middleware";

// VER-126: na homologação, o acesso passa por Cloudflare → Traefik (Coolify) → API. Cada proxy
// acrescenta ao X-Forwarded-For o IP de quem se conectou a ele, e a borda da Cloudflare que
// chega ao Traefik muda entre os pedidos. Estes testes montam uma app mínima com o middleware
// para fixar qual valor de "trust proxy" (TRUST_PROXY) faz o limite valer por visitante.

const LIMIT = 2;
const VISITOR = "200.10.20.30";

function buildApp(options: {
	trustProxyHops?: number;
	keyGenerator?: (req: express.Request) => string;
}) {
	const app = express();
	if (options.trustProxyHops) {
		app.set("trust proxy", options.trustProxyHops);
	}
	app.use(express.json());
	app.post(
		"/limitada",
		rateLimit({
			windowMs: 60_000,
			max: LIMIT,
			keyGenerator: options.keyGenerator,
		}),
		(_req, res) => {
			res.status(200).json({ success: true });
		},
	);
	return app;
}

// Envia pedidos seguidos e devolve os status, na ordem
async function statuses(
	app: express.Express,
	count: number,
	forwardedFor: (i: number) => string,
	body: (i: number) => object = () => ({}),
): Promise<number[]> {
	const result: number[] = [];
	for (let i = 0; i < count; i++) {
		const response = await request(app)
			.post("/limitada")
			.set("X-Forwarded-For", forwardedFor(i))
			.send(body(i));
		result.push(response.status);
	}
	return result;
}

// O que o Traefik entrega à API: o IP do visitante (posto pela Cloudflare) e o da borda
const throughCloudflare = (i: number) => `${VISITOR}, 172.71.0.${i + 1}`;

describe("limite por IP atrás de Cloudflare + Traefik (VER-126)", () => {
	it("com um só proxy confiável, a borda variando nunca alcança o limite (o bug)", async () => {
		const app = buildApp({ trustProxyHops: 1 });

		expect(await statuses(app, LIMIT + 3, throughCloudflare)).toEqual([
			200, 200, 200, 200, 200,
		]);
	});

	it("com dois proxies confiáveis, o limite vale para o visitante", async () => {
		const app = buildApp({ trustProxyHops: 2 });

		expect(await statuses(app, LIMIT + 2, throughCloudflare)).toEqual([
			200, 200, 429, 429,
		]);
	});

	it("com dois proxies confiáveis, um X-Forwarded-For forjado não burla o limite", async () => {
		const app = buildApp({ trustProxyHops: 2 });
		// A Cloudflare acrescenta o IP real depois do valor que o visitante mandou
		const forged = (i: number) => `9.9.9.${i + 1}, ${throughCloudflare(i)}`;

		expect(await statuses(app, LIMIT + 2, forged)).toEqual([
			200, 200, 429, 429,
		]);
	});
});

describe("chave personalizada do limite (VER-126)", () => {
	const emailKey = (req: express.Request) =>
		`email:${String(req.body.email).toLowerCase()}`;

	it("conta pela chave informada, mesmo com IPs diferentes", async () => {
		const app = buildApp({ trustProxyHops: 1, keyGenerator: emailKey });
		const differentIps = (i: number) => `10.0.0.${i + 1}`;

		expect(
			await statuses(app, LIMIT + 1, differentIps, () => ({
				email: "a@teste.verdear.dev",
			})),
		).toEqual([200, 200, 429]);
	});

	it("chaves diferentes têm contadores separados", async () => {
		const app = buildApp({ keyGenerator: emailKey });

		expect(
			await statuses(
				app,
				LIMIT + 1,
				() => VISITOR,
				(i) => ({ email: `${i}@teste.verdear.dev` }),
			),
		).toEqual([200, 200, 200]);
	});
});
