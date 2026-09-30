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
  UpdateDateColumn,
} from "typeorm";
import { ProductCategory } from "./ProductCategory";
import { ProductImage } from "./ProductImage";
import { ProductWarning } from "./ProductWarning";

export type DosageForm = "tablet" | "syrup";
export type PublicationStatus = "DRAFT" | "PUBLISHED";

export type ProductDosage = {
  id: string;
  label_title?: string | null;
  description?: string | null;
};

@Entity({ name: "products" })
export class Product {
  @PrimaryGeneratedColumn("increment", { type: "bigint" })
  id!: string;

  @Index("idx_products_category")
  @Column({ name: "category_id", type: "bigint", nullable: true })
  categoryId?: string | null;

  @ManyToOne(() => ProductCategory, (category) => category.products, {
    onDelete: "SET NULL",
    nullable: true,
  })
  @JoinColumn({ name: "category_id" })
  category?: ProductCategory | null;

  @Column({ type: "varchar", length: 255 })
  name!: string;

  @Column({
    name: "dosage_form",
    type: "enum",
    enumName: "dosage_form_enum",
    enum: ["tablet", "syrup"],
    nullable: true,
  })
  dosageForm?: DosageForm | null;

  @Column({ name: "is_active", type: "boolean", default: true })
  isActive!: boolean;

  @Column({
    name: "publication_status",
    type: "enum",
    enumName: "publication_status_enum",
    enum: ["DRAFT", "PUBLISHED"],
    default: "DRAFT",
  })
  publicationStatus!: PublicationStatus;

  @Column({ name: "published_at", type: "timestamptz", nullable: true })
  publishedAt?: Date | null;

  @Column({ type: "text", nullable: true })
  indication?: string | null;

  @Column({ type: "text", nullable: true })
  composition?: string | null;

  @Column({ type: "varchar", length: 255, nullable: true })
  package?: string | null;

  @Column({ type: "varchar", length: 100, nullable: true })
  flavour?: string | null;

  @Column({
    name: "atc_classification",
    type: "varchar",
    length: 50,
    nullable: true,
  })
  atcClassification?: string | null;

  @Column({ type: "jsonb", default: () => "'[]'::jsonb" })
  dosages!: ProductDosage[];

  @OneToMany(() => ProductImage, (image) => image.product, {
    cascade: ["insert", "update"],
  })
  images!: ProductImage[];

  @OneToMany(() => ProductWarning, (warning) => warning.product, {
    cascade: ["insert", "update"],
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
