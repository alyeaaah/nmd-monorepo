import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinTable,
  ManyToMany,
  OneToOne,
} from "typeorm";
import { Role } from "./Role";
import { StaffProfile } from "./StaffProfile";

export type AuthProvider = "credentials" | "google";

@Entity({ name: "users" })
export class User {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Index({ unique: true })
  @Column({ type: "varchar", length: 255 })
  email!: string;

  @Column({ type: "varchar", length: 255 })
  name!: string;

  @Column({ type: "varchar", length: 512, nullable: true })
  avatarUrl?: string | null;

  @Column({ type: "varchar", length: 255, nullable: true })
  passwordHash?: string | null;

  @Column({ type: "varchar", length: 32, default: "credentials" })
  authProvider!: AuthProvider;

  @Index({ unique: true })
  @Column({ type: "varchar", length: 255, nullable: true })
  googleId?: string | null;

  @Column({ type: "varchar", length: 255, nullable: true })
  passwordResetTokenHash?: string | null;

  @Column({ type: "timestamp", nullable: true })
  passwordResetExpiresAt?: Date | null;

  @Column({ type: "timestamp", nullable: true })
  emailVerifiedAt?: Date | null;

  @ManyToMany(() => Role, (role) => role.users)
  @JoinTable({
    name: "user_roles",
    joinColumn: { name: "user_id", referencedColumnName: "id" },
    inverseJoinColumn: { name: "role_id", referencedColumnName: "id" },
  })
  roles!: Role[];

  @OneToOne(() => StaffProfile, (staffProfile) => staffProfile.user)
  staffProfile?: StaffProfile | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
