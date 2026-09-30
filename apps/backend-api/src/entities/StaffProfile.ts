import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { User } from "./User";

export type StaffOnboardingState = "waiting" | "active" | "inactive";

@Entity({ name: "staff_profiles" })
export class StaffProfile {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Index({ unique: true })
  @Column({ name: "user_id", type: "uuid" })
  userId!: string;

  @OneToOne(() => User, (user) => user.staffProfile, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user!: User;

  @Column({ type: "varchar", length: 32, nullable: true })
  phone?: string | null;

  @Column({ name: "is_enabled", type: "boolean", default: true })
  isEnabled!: boolean;

  @Column({
    name: "onboarding_state",
    type: "varchar",
    length: 16,
    default: "waiting",
  })
  onboardingState!: StaffOnboardingState;

  @Column({ name: "invited_at", type: "timestamp", nullable: true })
  invitedAt?: Date | null;

  @Column({
    name: "invitation_token_hash",
    type: "varchar",
    length: 64,
    nullable: true,
  })
  invitationTokenHash?: string | null;

  @Column({ name: "invitation_expires_at", type: "timestamp", nullable: true })
  invitationExpiresAt?: Date | null;

  @Column({ name: "invitation_consumed_at", type: "timestamp", nullable: true })
  invitationConsumedAt?: Date | null;

  @Column({ name: "accepted_at", type: "timestamp", nullable: true })
  acceptedAt?: Date | null;

  @Column({ name: "disabled_at", type: "timestamp", nullable: true })
  disabledAt?: Date | null;

  @Column({ name: "removed_at", type: "timestamp", nullable: true })
  removedAt?: Date | null;

  @Column({ name: "removal_reason", type: "text", nullable: true })
  removalReason?: string | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
