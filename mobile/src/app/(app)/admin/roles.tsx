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
import { CheckSquare, Pencil, Plus, Search, Shield, Square, Trash2, X } from "lucide-react-native";
import { adminApi } from "../../../api/admin.api";
import { PermissionGate } from "../../../components/auth/PermissionGate";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { CodeChip } from "../../../components/ui/CodeChip";
import { useAlert } from "../../../components/ui/ConfirmDialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Field, Input } from "../../../components/ui/FormInput";
import { ModalSheet } from "../../../components/ui/ModalSheet";
import { useToast } from "../../../components/ui/Toast";
import { useAuth } from "../../../context/AuthContext";
import { COLORS, FONTS, RADII, SPACING } from "../../../theme/tokens";
import {
  PERMISSION_GROUPS,
  PERMISSION_LABELS,
  type RoleListItem,
} from "../../../types";

function RolesContent() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useAlert();
  const queryClient = useQueryClient();

  const canCreate = hasPermission("roles:create");
  const canEdit = hasPermission("roles:edit");
  const canDelete = hasPermission("roles:delete");

  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RoleListItem | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const {
    data: roles = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["roles", "all"],
    queryFn: () => adminApi.listRoles(false),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        (r.description || "").toLowerCase().includes(q)
    );
  }, [roles, search]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setCode("");
    setDescription("");
    setSelectedPerms(["dashboard:view", "meetings:view:own", "notifications:view"]);
    setFormOpen(true);
  };

  const openEdit = (r: RoleListItem) => {
    setEditing(r);
    setName(r.name);
    setCode(r.code);
    setDescription(r.description || "");
    setSelectedPerms(r.permissions || []);
    setFormOpen(true);
  };

  const togglePerm = (perm: string) => {
    setSelectedPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleSave = async () => {
    if (name.trim().length < 2 || selectedPerms.length === 0) {
      showToast("Provide a role name and select at least one permission.", "error");
      return;
    }
    if (!editing && !/^[A-Z][A-Z0-9_]*$/.test(code.trim())) {
      showToast("Role code must be uppercase letters, numbers, or underscores.", "error");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await adminApi.updateRole(editing.id, {
          name: name.trim(),
          description: description.trim() || null,
          permissions: selectedPerms,
        });
        showToast("Role updated.", "success");
      } else {
        await adminApi.createRole({
          name: name.trim(),
          code: code.trim(),
          description: description.trim() || null,
          permissions: selectedPerms,
        });
        showToast("Role created.", "success");
      }
      setFormOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["roles"] });
    } catch (err: any) {
      showToast(err?.message || "Failed to save role.", "error");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (r: RoleListItem) => {
    if (r.isSystem) {
      showToast("System roles cannot be deleted.", "error");
      return;
    }
    const ok = await confirm({
      title: "Delete Role",
      message: `Delete role "${r.name}"?`,
      tone: "danger",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    try {
      await adminApi.deleteRole(r.id);
      await queryClient.invalidateQueries({ queryKey: ["roles"] });
      showToast("Role deleted.", "info");
    } catch (err: any) {
      showToast(err?.message || "Failed to delete role.", "error");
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
            placeholder="Search roles..."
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
            New
          </Button>
        ) : null}
      </View>

      {isLoading && roles.length === 0 ? (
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
              <EmptyState
                title="No roles found"
                description="Configure roles and permission groups here."
                icon={<Shield size={28} color={COLORS.inkSubtle} />}
              />
            </Card>
          }
          renderItem={({ item }) => (
            <Card style={styles.card}>
              <View style={styles.rowBetween}>
                <CodeChip>{item.code}</CodeChip>
                <View style={styles.rowGap}>
                  {item.isSystem ? <Badge tone="brand">System</Badge> : null}
                  <Badge tone="neutral">{`${item.userCount} users`}</Badge>
                </View>
              </View>
              <Text style={styles.roleName}>{item.name}</Text>
              {item.description ? (
                <Text style={styles.roleDesc}>{item.description}</Text>
              ) : null}
              <View style={styles.footer}>
                <Text style={styles.permCount}>
                  {item.permissions.length} permission(s)
                </Text>
                <View style={styles.rowGap}>
                  {canEdit ? (
                    <Pressable
                      onPress={() => openEdit(item)}
                      style={styles.iconBtn}
                    >
                      <Pencil size={15} color={COLORS.brand} />
                    </Pressable>
                  ) : null}
                  {canDelete && !item.isSystem ? (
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
          )}
        />
      )}

      <ModalSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Role: ${editing.name}` : "Create Custom Role"}
        subtitle={`${selectedPerms.length} permission(s) selected`}
        footer={
          <Button variant="primary" loading={saving} onPress={handleSave}>
            {editing ? "Save Changes" : "Create Role"}
          </Button>
        }
      >
        <Field label="Role Name" required>
          <Input value={name} onChangeText={setName} placeholder="e.g. Fleet Dispatcher" />
        </Field>
        {!editing ? (
          <Field label="Code (UPPERCASE_SNAKE)" required>
            <Input
              value={code}
              onChangeText={setCode}
              placeholder="e.g. FLEET_DISPATCHER"
              autoCapitalize="characters"
            />
          </Field>
        ) : null}
        <Field label="Description">
          <Input value={description} onChangeText={setDescription} multiline />
        </Field>

        <View style={styles.groupsStack}>
          {PERMISSION_GROUPS.map((group) => (
            <View key={group.label} style={styles.groupBox}>
              <Text style={styles.groupTitle}>{group.label}</Text>
              {group.permissions.map((perm) => {
                const checked = selectedPerms.includes(perm);
                return (
                  <Pressable
                    key={perm}
                    onPress={() => togglePerm(perm)}
                    style={styles.permRow}
                  >
                    {checked ? (
                      <CheckSquare size={17} color={COLORS.brand} />
                    ) : (
                      <Square size={17} color={COLORS.inkSubtle} />
                    )}
                    <Text style={styles.permLabel}>
                      {PERMISSION_LABELS[perm] || perm}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </ModalSheet>
    </View>
  );
}

export default function RolesScreen() {
  return (
    <PermissionGate permission="roles:view" resourceName="Role Management">
      <RolesContent />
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
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowGap: { flexDirection: "row", alignItems: "center", gap: 6 },
  roleName: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.ink },
  roleDesc: { fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.inkBody },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
  },
  permCount: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.brand },
  iconBtn: {
    padding: 7,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.canvas,
  },
  groupsStack: { gap: 12, marginTop: 4 },
  groupBox: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
    backgroundColor: COLORS.canvas,
    gap: 8,
  },
  groupTitle: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.ink },
  permRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  permLabel: { flex: 1, fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.inkBody },
});
