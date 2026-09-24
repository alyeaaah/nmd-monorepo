import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn
} from "typeorm";
import { ProductCategory } from "./ProductCategory";
import { ProductImage } from "./ProductImage";
import { ProductWarning } from "./ProductWarning";

export type DosageForm = "tablet" | "syrup";

export type ProductDosage = {
  id: string;
  label_title: string;
  description: string;
};

@Entity({ name: "products" })
export class Product {
  @PrimaryGeneratedColumn("increment", { type: "bigint" })
  id!: string;

  @Index("idx_products_category")
  @Column({ name: "category_id", type: "bigint" })
  categoryId!: string;

  @ManyToOne(() => ProductCategory, (category) => category.products, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "category_id" })
  category!: ProductCategory;

  @Column({ type: "varchar", length: 255 })
  name!: string;

  @Column({ name: "dosage_form", type: "enum", enumName: "dosage_form_enum", enum: ["tablet", "syrup"] })
  dosageForm!: DosageForm;

  @Column({ name: "is_active", type: "boolean", default: true })
  isActive!: boolean;

  @Column({ type: "text" })
  indication!: string;

  @Column({ type: "text" })
  composition!: string;

  @Column({ type: "varchar", length: 255 })
  package!: string;

  @Column({ type: "varchar", length: 100, nullable: true })
  flavour?: string | null;

  @Column({ name: "atc_classification", type: "varchar", length: 50 })
  atcClassification!: string;

  @Column({ type: "jsonb", default: () => "'[]'::jsonb" })
  dosages!: ProductDosage[];

  @OneToMany(() => ProductImage, (image) => image.product, {
    cascade: ["insert", "update"]
  })
  images!: ProductImage[];

  @OneToMany(() => ProductWarning, (warning) => warning.product, {
    cascade: ["insert", "update"]
  })
  warnings!: ProductWarning[];

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt!: Date;

  @Index("idx_products_deleted_at", { where: "deleted_at IS NULL" })
  @DeleteDateColumn({ name: "deleted_at", type: "timestamptz", nullable: true })
  deletedAt?: Date | null;
}
