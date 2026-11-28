import React, { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Check, Search, X } from "lucide-react-native";
import type { UserLite } from "../../types";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import { Avatar } from "./Avatar";
import { Button } from "./Button";
import { Input } from "./FormInput";
import { ModalSheet } from "./ModalSheet";

export function SearchableUserSheet({
  open,
  onClose,
  users,
  mode = "single",
  selectedIds,
  onConfirm,
  title = "Select User",
}: {
  open: boolean;
  onClose: () => void;
  users: UserLite[];
  mode?: "single" | "multi";
  selectedIds: string[];
  onConfirm: (ids: string[]) => void;
  title?: string;
}) {
  const [search, setSearch] = useState("");
  const [draftIds, setDraftIds] = useState<string[]>(selectedIds);

  React.useEffect(() => {
    if (open) {
      setDraftIds(selectedIds);
      setSearch("");
    }
  }, [open, selectedIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.jobTitle || "").toLowerCase().includes(q) ||
        (u.department?.name || "").toLowerCase().includes(q)
    );
  }, [users, search]);

  const toggle = (id: string) => {
    if (mode === "single") {
      onConfirm([id]);
      onClose();
      return;
    }
    setDraftIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={title}
      subtitle={mode === "multi" ? `${draftIds.length} selected` : undefined}
      footer={
        mode === "multi" ? (
          <View style={styles.footerRow}>
            <Button variant="secondary" compact onPress={() => setDraftIds([])}>
              Clear
            </Button>
            <Button
              variant="primary"
              compact
              onPress={() => {
                onConfirm(draftIds);
                onClose();
              }}
            >
              {`Done (${draftIds.length})`}
            </Button>
          </View>
        ) : undefined
      }
    >
      <View style={styles.searchBox}>
        <Search size={16} color={COLORS.inkSubtle} />
        <Input
          value={search}
          onChangeText={setSearch}
          placeholder="Search by name, email, department..."
          style={styles.searchInput}
          autoCapitalize="none"
        />
        {search ? (
          <Pressable onPress={() => setSearch("")} hitSlop={8}>
            <X size={16} color={COLORS.inkSubtle} />
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        scrollEnabled={false}
        ItemSeparatorComponent={() => <View style={styles.sep} />}
        ListEmptyComponent={
          <Text style={styles.empty}>No matching users found.</Text>
        }
        renderItem={({ item }) => {
          const checked = draftIds.includes(item.id);
          return (
            <Pressable
              onPress={() => toggle(item.id)}
              style={[styles.row, checked && styles.rowSelected]}
            >
              <Avatar
                name={item.name}
                color={item.avatarColor}
                url={item.avatarUrl}
                size="sm"
              />
              <View style={styles.meta}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.sub} numberOfLines={1}>
                  {item.jobTitle || item.email || "Staff"}
                  {item.department?.name ? ` · ${item.department.name}` : ""}
                </Text>
              </View>
              <View style={[styles.checkBox, checked && styles.checkBoxActive]}>
                {checked ? <Check size={14} color={COLORS.white} /> : null}
              </View>
            </Pressable>
          );
        }}
      />
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    backgroundColor: COLORS.canvas,
    gap: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    borderWidth: 0,
    backgroundColor: "transparent",
    paddingHorizontal: 0,
    minHeight: 40,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    paddingVertical: 10,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADII.md,
  },
  rowSelected: {
    backgroundColor: COLORS.brandSoft,
  },
  meta: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: FONTS.medium,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  sub: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    color: COLORS.inkMuted,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.surface,
  },
  checkBoxActive: {
    backgroundColor: COLORS.brand,
    borderColor: COLORS.brand,
  },
  sep: {
    height: 1,
    backgroundColor: COLORS.surfaceSubtle,
  },
  empty: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: COLORS.inkMuted,
    textAlign: "center",
    paddingVertical: 20,
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: SPACING.sm,
  },
});
