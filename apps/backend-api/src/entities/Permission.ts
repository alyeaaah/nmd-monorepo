import { Check, Column, Entity, OneToMany, PrimaryColumn, Unique } from "typeorm";
import { RolePermission } from "./RolePermission";

@Entity({ name: "permissions" })
@Unique("UQ_permissions_resource_action", ["resource", "action"])
@Check("CHK_permissions_action", `"action" IN ('view', 'create', 'update', 'delete')`)
@Check("CHK_permissions_code", `"code" = "resource" || '.' || "action"`)
export class Permission {
  @PrimaryColumn({ type: "varchar", length: 100 })
  code!: string;

  @Column({ type: "varchar", length: 64 })
  resource!: string;

  @Column({ type: "varchar", length: 16 })
  action!: string;

  @OneToMany(() => RolePermission, (rolePermission) => rolePermission.permission)
  rolePermissions!: RolePermission[];
}
