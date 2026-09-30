# Staff Profile Migration Notes

Migration `1790202538611-CreateStaffProfiles` adds explicit dashboard staff
membership through the `staff_profiles` table.

## Upgrade Behavior

- Existing `users`, passwords, and `user_roles` rows are preserved.
- The migration backfills staff profiles only for users assigned the reserved
  `admin` or `superadmin` roles. This preserves current usable administrators
  without promoting every public account or every role-bearing user to staff.
- Backfilled profiles use `onboarding_state = 'active'`, `is_enabled = true`,
  `accepted_at = users.email_verified_at` when available, otherwise the
  migration time.
- Historical phone data is not invented. Backfilled `phone` is `NULL`.

## Rollback Behavior

- `down` drops `staff_profiles` and its indexes only.
- Public user records, credential fields, roles, and user-role memberships are
  left intact.
- Any staff profile lifecycle metadata created after migration is removed on
  rollback, so rollback should be exercised only against a disposable database
  or with a planned backup.
