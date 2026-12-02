import {
	Column,
	CreateDateColumn,
	Entity,
	Index,
	JoinColumn,
	ManyToOne,
	PrimaryGeneratedColumn,
	Unique,
} from "typeorm";
import { User } from "./User";

/**
 * Token de redefinição de senha (VER-120). Guarda só o hash SHA-256 do token enviado
 * por e-mail: quem lê o banco não consegue montar o link. Uso único e com prazo.
 */
@Entity("password_reset_tokens")
@Unique("UQ_password_reset_tokens_token_hash", ["token_hash"])
@Index("IDX_password_reset_tokens_user_id", ["user_id"])
export class PasswordResetToken {
	@PrimaryGeneratedColumn("uuid", {
		primaryKeyConstraintName: "PK_password_reset_tokens",
	})
	id!: string;

	@Column({ type: "uuid", name: "user_id" })
	user_id!: string;

	@ManyToOne(() => User, { onDelete: "CASCADE" })
	@JoinColumn({
		name: "user_id",
		foreignKeyConstraintName: "FK_password_reset_tokens_user_id",
	})
	user!: User;

	// SHA-256 em hexadecimal (64 caracteres)
	@Column({ type: "varchar", length: 64 })
	token_hash!: string;

	@Column({ type: "timestamptz" })
	expires_at!: Date;

	// Nulo enquanto o token pode ser usado; preenchido no uso ou na invalidação
	@Column({ type: "timestamptz", nullable: true })
	used_at!: Date | null;

	@CreateDateColumn({ type: "timestamptz" })
	created_at!: Date;
}
