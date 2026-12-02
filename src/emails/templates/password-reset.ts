import {
	escapeHtml,
	paragraph,
	type RenderedEmail,
	renderLayout,
	renderText,
} from "@/emails/layout";

export interface PasswordResetEmailInput {
	name: string;
	// Link completo para a tela de redefinição, já com o token
	resetUrl: string;
	validityMinutes: number;
}

/**
 * Recuperação de senha (VER-120). Traz o botão com o link de uso único, o prazo de
 * validade e o aviso para ignorar a mensagem caso a pessoa não tenha feito o pedido.
 */
export function passwordResetEmail(
	input: PasswordResetEmailInput,
): RenderedEmail {
	const title = "Redefinição de senha";
	const subject = "Redefina a sua senha do VerdeAr";

	const intro =
		"Recebemos um pedido para redefinir a senha da sua conta no VerdeAr.";
	const validity = `O link vale por ${input.validityMinutes} minutos e só pode ser usado uma vez. Depois disso, peça uma nova recuperação.`;
	const ignore =
		"Se você não pediu a redefinição, ignore este e-mail: a sua senha continua a mesma.";
	const fallback =
		"Se o botão não funcionar, copie e cole este endereço no navegador:";
	const action = "Para criar uma nova senha, use o botão abaixo.";

	const cta = { label: "Redefinir senha", url: input.resetUrl };

	const html = renderLayout({
		title,
		preheader: intro,
		bodyHtml: [
			paragraph(`Olá, ${escapeHtml(input.name)}!`),
			paragraph(escapeHtml(intro)),
			paragraph(escapeHtml(validity)),
			paragraph(escapeHtml(ignore)),
			paragraph(
				`${escapeHtml(fallback)}<br><span style="word-break:break-all;">${escapeHtml(input.resetUrl)}</span>`,
			),
			paragraph(escapeHtml(action)),
		].join("\n"),
		cta,
	});

	// No texto puro, o link sai na linha do botão ("Redefinir senha: <link>")
	const text = renderText(
		title,
		[`Olá, ${input.name}!`, "", intro, "", validity, "", ignore],
		cta,
	);

	return { subject, html, text };
}
