import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from "typeorm";
import { Product } from "./Product";

export type WarningStatus = "CONSULT_DOCTOR" | "NOT_RECOMMENDED";

@Entity({ name: "product_warnings" })
export class ProductWarning {
  @PrimaryGeneratedColumn("increment", { type: "bigint" })
  id!: string;

  @Index("idx_product_warnings_product")
  @Column({ name: "product_id", type: "bigint" })
  productId!: string;

  @ManyToOne(() => Product, (product) => product.warnings, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "product_id" })
  product!: Product;

  @Column({ name: "label_title", type: "varchar", length: 100, nullable: true })
  labelTitle?: string | null;

  @Column({
    type: "enum",
    enumName: "warning_status_enum",
    enum: ["CONSULT_DOCTOR", "NOT_RECOMMENDED"],
    nullable: true,
  })
  status?: WarningStatus | null;

  @Column({ type: "text", nullable: true })
  description?: string | null;

  @Column({ name: "sort_order", type: "int", default: 0 })
  sortOrder!: number;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
}
