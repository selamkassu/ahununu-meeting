import React, { useState } from "react";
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
import { Building2, Pencil, Plus, Trash2, UserCircle } from "lucide-react-native";
import { adminApi } from "../../../api/admin.api";
import { PermissionGate } from "../../../components/auth/PermissionGate";
import { Avatar } from "../../../components/ui/Avatar";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { CodeChip } from "../../../components/ui/CodeChip";
import { useAlert } from "../../../components/ui/ConfirmDialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Field, Input } from "../../../components/ui/FormInput";
import { ModalSheet } from "../../../components/ui/ModalSheet";
import { SearchableUserSheet } from "../../../components/ui/SearchableUserSheet";
import { useToast } from "../../../components/ui/Toast";
import { useAuth } from "../../../context/AuthContext";
import { COLORS, FONTS, RADII, SPACING } from "../../../theme/tokens";
import type { Department } from "../../../types";

function DepartmentsContent() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useAlert();
  const queryClient = useQueryClient();

  const canCreate = hasPermission("departments:create");
  const canEdit = hasPermission("departments:edit");
  const canDelete = hasPermission("departments:delete");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [headId, setHeadId] = useState<string | null>(null);
  const [headPickerOpen, setHeadPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const {
    data: departments = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["departments"],
    queryFn: adminApi.listDepartments,
  });

  const { data: users = [] } = useQuery({
    queryKey: ["users", "active"],
    queryFn: () => adminApi.listUsers({ isActive: true, limit: 200 }),
  });

  const openCreate = () => {
    setEditing(null);
    setName("");
    setCode("");
    setDescription("");
    setHeadId(null);
    setFormOpen(true);
  };

  const openEdit = (dept: Department) => {
    setEditing(dept);
    setName(dept.name);
    setCode(dept.code);
    setDescription(dept.description || "");
    setHeadId(dept.headId || null);
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (name.trim().length < 2 || code.trim().length < 2) {
      showToast("Provide a department name and 2–10 character code.", "error");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await adminApi.updateDepartment(editing.id, {
          name: name.trim(),
          code: code.trim().toUpperCase(),
          description: description.trim() || null,
          headId,
        });
        showToast("Department updated.", "success");
      } else {
        await adminApi.createDepartment({
          name: name.trim(),
          code: code.trim().toUpperCase(),
          description: description.trim() || null,
          headId,
        });
        showToast("Department created.", "success");
      }
      setFormOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["departments"] });
    } catch (err: any) {
      showToast(err?.message || "Failed to save department.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (dept: Department) => {
    try {
      await adminApi.toggleDepartmentActive(dept.id);
      await queryClient.invalidateQueries({ queryKey: ["departments"] });
    } catch (err: any) {
      showToast(err?.message || "Failed to update status.", "error");
    }
  };

  const handleDelete = async (dept: Department) => {
    const ok = await confirm({
      title: "Delete Department",
      message: `Delete "${dept.name}"? Departments in use cannot be deleted.`,
      tone: "danger",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    try {
      await adminApi.deleteDepartment(dept.id);
      await queryClient.invalidateQueries({ queryKey: ["departments"] });
      showToast("Department deleted.", "info");
    } catch (err: any) {
      showToast(err?.message || "Failed to delete department.", "error");
    }
  };

  const selectedHead = users.find((u) => u.id === headId);

  return (
    <View style={styles.container}>
      {canCreate ? (
        <View style={styles.topBar}>
          <Button
            variant="primary"
            compact
            onPress={openCreate}
            icon={<Plus size={15} color={COLORS.white} />}
          >
            New Department
          </Button>
        </View>
      ) : null}

      {isLoading && departments.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.brand} />
        </View>
      ) : (
        <FlatList
          data={departments}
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
                title="No departments"
                description="Create company departments to organize users and meetings."
                icon={<Building2 size={28} color={COLORS.inkSubtle} />}
              />
            </Card>
          }
          renderItem={({ item }) => (
            <Card style={styles.card}>
              <View style={styles.rowBetween}>
                <CodeChip>{item.code}</CodeChip>
                <Badge tone={item.isActive ? "success" : "neutral"}>
                  {item.isActive ? "Active" : "Inactive"}
                </Badge>
              </View>
              <Text style={styles.name}>{item.name}</Text>
              {item.description ? (
                <Text style={styles.desc}>{item.description}</Text>
              ) : null}

              {item.head ? (
                <View style={styles.headRow}>
                  <Avatar name={item.head.name} color={item.head.avatarColor} size="xs" />
                  <Text style={styles.headText}>Head: {item.head.name}</Text>
                </View>
              ) : null}

              <View style={styles.footer}>
                <Text style={styles.counts}>
                  {item._count?.users ?? 0} users · {item._count?.meetings ?? 0} meetings
                </Text>
                <View style={styles.actions}>
                  {canEdit ? (
                    <>
                      <Button
                        variant="secondary"
                        compact
                        onPress={() => handleToggle(item)}
                      >
                        {item.isActive ? "Deactivate" : "Activate"}
                      </Button>
                      <Pressable
                        onPress={() => openEdit(item)}
                        style={styles.iconBtn}
                      >
                        <Pencil size={15} color={COLORS.brand} />
                      </Pressable>
                    </>
                  ) : null}
                  {canDelete ? (
                    <Pressable
                      onPress={() => handleDelete(item)}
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
        title={editing ? "Edit Department" : "New Department"}
        footer={
          <Button variant="primary" loading={saving} onPress={handleSave}>
            {editing ? "Save Changes" : "Create Department"}
          </Button>
        }
      >
        <Field label="Department Name" required>
          <Input value={name} onChangeText={setName} placeholder="e.g. Fleet Operations" />
        </Field>
        <Field label="Code (2–10 characters)" required>
          <Input
            value={code}
            onChangeText={setCode}
            placeholder="e.g. FLT"
            autoCapitalize="characters"
            maxLength={10}
          />
        </Field>
        <Field label="Description">
          <Input value={description} onChangeText={setDescription} multiline />
        </Field>
        <Field label="Department Head">
          <Pressable
            onPress={() => setHeadPickerOpen(true)}
            style={styles.headPicker}
          >
            <UserCircle size={17} color={COLORS.brand} />
            <Text style={styles.headPickerText}>
              {selectedHead ? selectedHead.name : "Select department head (optional)"}
            </Text>
          </Pressable>
          {headId ? (
            <Pressable onPress={() => setHeadId(null)}>
              <Text style={styles.clearHead}>Remove department head</Text>
            </Pressable>
          ) : null}
        </Field>
      </ModalSheet>

      <SearchableUserSheet
        open={headPickerOpen}
        onClose={() => setHeadPickerOpen(false)}
        users={users}
        mode="single"
        selectedIds={headId ? [headId] : []}
        onConfirm={(ids) => setHeadId(ids[0] || null)}
        title="Select Department Head"
      />
    </View>
  );
}

export default function DepartmentsScreen() {
  return (
    <PermissionGate permission="departments:view" resourceName="Departments">
      <DepartmentsContent />
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.canvas },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBar: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    padding: SPACING.md,
    alignItems: "flex-end",
  },
  listContent: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  card: { padding: SPACING.lg, gap: 8 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  name: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.ink },
  desc: { fontFamily: FONTS.regular, fontSize: 12.5, color: COLORS.inkBody },
  headRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  headText: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.inkSecondary },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
  },
  counts: { fontFamily: FONTS.mono, fontSize: 11.5, color: COLORS.inkMuted },
  actions: { flexDirection: "row", alignItems: "center", gap: 6 },
  iconBtn: {
    padding: 7,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.canvas,
  },
  headPicker: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    minHeight: 44,
    backgroundColor: COLORS.surface,
  },
  headPickerText: { fontFamily: FONTS.regular, fontSize: 14, color: COLORS.ink },
  clearHead: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.danger, marginTop: 4 },
});
