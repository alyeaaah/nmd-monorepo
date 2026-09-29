import { Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { Permission } from "./Permission";
import { Role } from "./Role";

@Entity({ name: "role_permissions" })
@Index("IDX_role_permissions_permission_code", ["permissionCode"])
export class RolePermission {
  @PrimaryColumn({ name: "role_id", type: "uuid" })
  roleId!: string;

  @PrimaryColumn({ name: "permission_code", type: "varchar", length: 100 })
  permissionCode!: string;

  @ManyToOne(() => Role, (role) => role.rolePermissions, { onDelete: "CASCADE" })
  @JoinColumn({ name: "role_id" })
  role!: Role;

  @ManyToOne(() => Permission, (permission) => permission.rolePermissions, {
    onDelete: "RESTRICT"
  })
  @JoinColumn({ name: "permission_code" })
  permission!: Permission;
}
