import { cnpj as cnpjValidator, cpf as cpfValidator } from "cpf-cnpj-validator";
import { z } from "zod";
import { UserRole } from "@/entities/enums";
import { structuredAddressInputSchema } from "./address.schema";

const baseRegisterSchema = z.object({
	name: z.string().min(2, "Nome deve ter pelo menos 2 caracteres").max(100),
	email: z.email("Formato de e-mail inválido"),
	password: z.string().min(6, "Senha deve ter no mínimo 6 caracteres"),
	cpf: z
		.string()
		.min(11, "CPF deve conter no mínimo 11 dígitos")
		.refine(
			(val) => cpfValidator.isValid(val.replace(/\D/g, "")),
			"CPF informado é inválido",
		)
		.transform((val) => val.replace(/\D/g, "")),
	role: z.nativeEnum(UserRole).default(UserRole.CLIENTE),
	phone: z.string().max(20).optional().nullable(),
	address: z.string().max(255).optional().nullable(),
	neighborhood_id: z.uuid("ID de bairro inválido").optional().nullable(),

	// Campos específicos para Vendedor Rural
	description: z.string().max(500).optional().nullable(),
	cnpj: z
		.string()
		.optional()
		.nullable()
		.refine(
			(val) => !val || cnpjValidator.isValid(val.replace(/\D/g, "")),
			"CNPJ informado é inválido",
		)
		.transform((val) => (val ? val.replace(/\D/g, "") : null)),
	farm_name: z.string().max(150).optional().nullable(),
});

export const registerSchema = baseRegisterSchema.extend(
	structuredAddressInputSchema.shape,
);

export const loginSchema = z.object({
	email: z.email("Formato de e-mail inválido"),
	password: z.string().min(1, "Senha é obrigatória"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

// Recuperação de senha (VER-120)
export const forgotPasswordSchema = z.object({
	email: z.email("Formato de e-mail inválido"),
});

// Mesmas regras de senha do `updatePasswordSchema`. O token só é conferido no service, para que
// qualquer valor errado receba a mesma resposta de link inválido.
export const resetPasswordSchema = z
	.object({
		token: z
			.string()
			.min(1, "Token de recuperação é obrigatório")
			.max(512, "Token de recuperação inválido"),
		new_password: z
			.string()
			.min(6, "Nova senha deve ter pelo menos 6 caracteres"),
		confirm_password: z
			.string()
			.min(6, "Confirmação de senha deve ter pelo menos 6 caracteres"),
	})
	.refine((data) => data.new_password === data.confirm_password, {
		message: "A nova senha e a confirmação de senha não coincidem",
		path: ["confirm_password"],
	});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
