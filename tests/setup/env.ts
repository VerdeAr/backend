// Executado em cada arquivo de teste, antes de qualquer importação da aplicação
import "./load-env";

// Guarantee integration suites never inherit a real RESEND_API_KEY from .env via dotenv/config
process.env.RESEND_API_KEY = "";

// Os testes criam vários usuários a partir do mesmo IP; um limite alto evita o 429 do
// cadastro sem exigir a variável no .env.test nem no CI (um valor definido prevalece)
process.env.REGISTER_RATE_LIMIT ||= "1000";

// Recuperação de senha (VER-120): limites acima do que o tests/password-reset.test.ts usa
// nos casos comuns, mas baixos o bastante para o último teste alcançar o 429
process.env.FORGOT_PASSWORD_RATE_LIMIT ||= "30";
process.env.RESET_PASSWORD_RATE_LIMIT ||= "30";

// Limite por e-mail do pedido do link (VER-126): acima dos pedidos que um mesmo e-mail faz
// nos casos comuns do tests/password-reset.test.ts
process.env.FORGOT_PASSWORD_EMAIL_RATE_LIMIT ||= "10";
