import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react-native";
import { adminApi } from "../../../api/admin.api";
import { PermissionGate } from "../../../components/auth/PermissionGate";
import { Avatar } from "../../../components/ui/Avatar";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { useAlert } from "../../../components/ui/ConfirmDialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Field, Input, PasswordInput } from "../../../components/ui/FormInput";
import { ModalSheet } from "../../../components/ui/ModalSheet";
import { useToast } from "../../../components/ui/Toast";
import { useAuth } from "../../../context/AuthContext";
import { COLORS, FONTS, RADII, SPACING } from "../../../theme/tokens";
import type { User, UserStatus } from "../../../types";

function UsersContent() {
  const { user: me, hasPermission } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useAlert();
  const queryClient = useQueryClient();

  const canCreate = hasPermission("users:create");
  const canEdit = hasPermission("users:edit");
  const canManageStatus = hasPermission("users:manage_status");
  const canDelete = hasPermission("users:delete");

  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [roleId, setRoleId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [saving, setSaving] = useState(false);

  const {
    data: users = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["users", "all"],
    queryFn: () => adminApi.listUsers(),
  });

  const { data: roles = [] } = useQuery({
    queryKey: ["roles"],
    queryFn: () => adminApi.listRoles(false),
  });

  const { data: departments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: adminApi.listDepartments,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.role?.name || "").toLowerCase().includes(q) ||
        (u.department?.name || "").toLowerCase().includes(q)
    );
  }, [users, search]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setJobTitle("");
    setRoleId(roles[0]?.id || "");
    setDepartmentId(departments[0]?.id || "");
    setFormOpen(true);
  };

  const openEdit = (u: User) => {
    setEditing(u);
    setName(u.name);
    setEmail(u.email || "");
    setPhone(u.phone || "");
    setPassword("");
    setJobTitle(u.jobTitle || "");
    setRoleId(u.roleId || u.role?.id || "");
    setDepartmentId(u.departmentId || u.department?.id || "");
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (name.trim().length < 2 || !email.trim() || !roleId || !departmentId) {
      showToast("Name, email, role, and department are required.", "error");
      return;
    }
    if (!editing && password.length < 6) {
      showToast("Password must be at least 6 characters.", "error");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await adminApi.updateUser(editing.id, {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          jobTitle: jobTitle.trim() || null,
          roleId,
          departmentId,
          ...(password.length >= 6 ? { password } : {}),
        });
        showToast("User updated.", "success");
      } else {
        await adminApi.createUser({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          password,
          roleId,
          departmentId,
          jobTitle: jobTitle.trim() || null,
        });
        showToast("User created.", "success");
      }
      setFormOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["users"] });
    } catch (err: any) {
      showToast(err?.message || "Failed to save user.", "error");
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (u: User, status: UserStatus) => {
    try {
      await adminApi.updateUserStatus(u.id, status);
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      showToast(`Set ${u.name} to ${status}.`, "info");
    } catch (err: any) {
      showToast(err?.message || "Failed to update status.", "error");
    }
  };

  const remove = async (u: User) => {
    const ok = await confirm({
      title: "Delete User",
      message: `Delete user "${u.name}"? Accounts with historical meeting records should be suspended or deactivated instead.`,
      tone: "danger",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    try {
      await adminApi.deleteUser(u.id);
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      showToast("User deleted.", "info");
    } catch (err: any) {
      showToast(err?.message || "Could not delete user.", "error");
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View style={styles.searchBox}>
          <Search size={16} color={COLORS.inkSubtle} />
          <Input
            value={search}
            onChangeText={setSearch}
            placeholder="Search users, roles, departments..."
            style={styles.searchInput}
            autoCapitalize="none"
          />
          {search ? (
            <Pressable onPress={() => setSearch("")} hitSlop={8}>
              <X size={16} color={COLORS.inkSubtle} />
            </Pressable>
          ) : null}
        </View>
        {canCreate ? (
          <Button
            variant="primary"
            compact
            onPress={openCreate}
            icon={<Plus size={15} color={COLORS.white} />}
          >
            Add
          </Button>
        ) : null}
      </View>

      {isLoading && users.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.brand} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => { void refetch(); }}
              tintColor={COLORS.brand}
              colors={[COLORS.brand]}
            />
          }
          ListEmptyComponent={
            <Card>
              <EmptyState title="No users found" description="Try adjusting your search query." />
            </Card>
          }
          renderItem={({ item }) => {
            const st = item.status || (item.isActive ? "ACTIVE" : "SUSPENDED");
            return (
              <Card style={styles.card}>
                <View style={styles.userRow}>
                  <Avatar
                    name={item.name}
                    color={item.avatarColor}
                    url={item.avatarUrl}
                    size="md"
                  />
                  <View style={styles.userMeta}>
                    <Text style={styles.userName}>{item.name}</Text>
                    <Text style={styles.userEmail} numberOfLines={1}>
                      {item.email}
                    </Text>
                    <View style={styles.badgeRow}>
                      <Badge tone="brand">{item.role?.name || "Member"}</Badge>
                      <Badge
                        tone={
                          st === "ACTIVE"
                            ? "success"
                            : st === "DEACTIVATED"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {st}
                      </Badge>
                    </View>
                  </View>
                </View>

                <Text style={styles.deptLine}>
                  {item.department?.name || "No department"}
                  {item.jobTitle ? ` · ${item.jobTitle}` : ""}
                </Text>

                <View style={styles.footer}>
                  {canManageStatus && item.id !== me?.id ? (
                    <View style={styles.statusBtns}>
                      {st !== "ACTIVE" ? (
                        <Button
                          variant="secondary"
                          compact
                          onPress={() => setStatus(item, "ACTIVE")}
                        >
                          Activate
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          compact
                          onPress={() => setStatus(item, "SUSPENDED")}
                        >
                          Suspend
                        </Button>
                      )}
                    </View>
                  ) : (
                    <View />
                  )}

                  <View style={styles.iconActions}>
                    {canEdit ? (
                      <Pressable
                        onPress={() => openEdit(item)}
                        style={styles.iconBtn}
                      >
                        <Pencil size={15} color={COLORS.brand} />
                      </Pressable>
                    ) : null}
                    {canDelete && item.id !== me?.id ? (
                      <Pressable
                        onPress={() => remove(item)}
                        style={styles.iconBtn}
                      >
                        <Trash2 size={15} color={COLORS.danger} />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </Card>
            );
          }}
        />
      )}

      <ModalSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit User" : "Create User"}
        footer={
          <Button variant="primary" loading={saving} onPress={handleSave}>
            {editing ? "Save Changes" : "Create User"}
          </Button>
        }
      >
        <Field label="Full Name" required>
          <Input value={name} onChangeText={setName} />
        </Field>
        <Field label="Work Email" required>
          <Input
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
        </Field>
        <Field label={editing ? "New Password (optional)" : "Password (min 6)"} required={!editing}>
          <PasswordInput value={password} onChangeText={setPassword} />
        </Field>
        <Field label="Job Title">
          <Input value={jobTitle} onChangeText={setJobTitle} />
        </Field>
        <Field label="Phone">
          <Input value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        </Field>
        <Field label="Role" required>
          <View style={styles.chipWrap}>
            {roles.map((r) => (
              <Pressable
                key={r.id}
                onPress={() => setRoleId(r.id)}
                style={[styles.choiceChip, roleId === r.id && styles.choiceChipActive]}
              >
                <Text
                  style={[
                    styles.choiceText,
                    roleId === r.id && styles.choiceTextActive,
                  ]}
                >
                  {r.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </Field>
        <Field label="Department" required>
          <View style={styles.chipWrap}>
            {departments.map((d) => (
              <Pressable
                key={d.id}
                onPress={() => setDepartmentId(d.id)}
                style={[
                  styles.choiceChip,
                  departmentId === d.id && styles.choiceChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.choiceText,
                    departmentId === d.id && styles.choiceTextActive,
                  ]}
                >
                  {d.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </Field>
      </ModalSheet>
    </View>
  );
}

export default function UsersScreen() {
  return (
    <PermissionGate permission="users:view" resourceName="User Management">
      <UsersContent />
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.canvas },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    padding: SPACING.md,
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    minHeight: 40,
  },
  searchInput: {
    flex: 1,
    borderWidth: 0,
    backgroundColor: "transparent",
    paddingHorizontal: 0,
    minHeight: 38,
  },
  listContent: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  card: { padding: SPACING.lg, gap: 8 },
  userRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  userMeta: { flex: 1, minWidth: 0, gap: 3 },
  userName: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.ink },
  userEmail: { fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.inkMuted },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 3 },
  deptLine: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkBody },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
  },
  statusBtns: { flexDirection: "row", gap: 6 },
  iconActions: { flexDirection: "row", gap: 6 },
  iconBtn: {
    padding: 7,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.canvas,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  choiceChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  choiceChipActive: { borderColor: COLORS.brand, backgroundColor: COLORS.brandSoft },
  choiceText: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.inkBody },
  choiceTextActive: { fontFamily: FONTS.bold, color: COLORS.brand },
});
