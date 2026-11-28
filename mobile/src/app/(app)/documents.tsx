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
import { router } from "expo-router";
import { Download, Eye, FileText, Search, Trash2, X } from "lucide-react-native";
import { meetingsApi } from "../../api/meetings.api";
import { PermissionGate } from "../../components/auth/PermissionGate";
import { Card } from "../../components/ui/Card";
import { CodeChip } from "../../components/ui/CodeChip";
import { useAlert } from "../../components/ui/ConfirmDialog";
import { EmptyState } from "../../components/ui/EmptyState";
import { Input } from "../../components/ui/FormInput";
import { useToast } from "../../components/ui/Toast";
import { useAuth } from "../../context/AuthContext";
import { previewOrShareDocument, shareDownloadedDocument } from "../../lib/files";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import { formatFileSize, formatShortDate } from "../../utils/formatters";

function DocumentsContent() {
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useAlert();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const canDownload = hasPermission("documents:download");

  const {
    data: docs = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["documents", "all"],
    queryFn: meetingsApi.getAllDocumentsOverview,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter(
      (d) =>
        d.fileName.toLowerCase().includes(q) ||
        d.meeting.title.toLowerCase().includes(q) ||
        d.meeting.code.toLowerCase().includes(q) ||
        d.uploadedBy.name.toLowerCase().includes(q)
    );
  }, [docs, search]);

  const canDeleteDoc = (doc: (typeof docs)[number]) => {
    if (hasPermission("ADMIN_OVERRIDE") || hasPermission("documents:delete:all")) {
      return true;
    }
    if (hasPermission("documents:delete:dept")) return true;
    if (
      hasPermission("documents:delete:own") &&
      (doc.uploadedBy.id === user?.id || doc.meeting.organizerId === user?.id)
    ) {
      return true;
    }
    return false;
  };

  const handleDelete = async (id: string, name: string) => {
    const ok = await confirm({
      title: "Delete Document",
      message: `Remove "${name}" permanently?`,
      tone: "danger",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    try {
      await meetingsApi.deleteDocumentGlobal(id);
      await queryClient.invalidateQueries({ queryKey: ["documents"] });
      showToast("Document deleted.", "info");
    } catch (err: any) {
      showToast(err?.message || "Failed to delete document.", "error");
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.searchWrap}>
        <View style={styles.searchBox}>
          <Search size={16} color={COLORS.inkSubtle} />
          <Input
            value={search}
            onChangeText={setSearch}
            placeholder="Search files, meetings, uploaders..."
            style={styles.searchInput}
            autoCapitalize="none"
          />
          {search ? (
            <Pressable onPress={() => setSearch("")} hitSlop={8}>
              <X size={16} color={COLORS.inkSubtle} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {isLoading && docs.length === 0 ? (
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
                title="No documents found"
                description="Documents attached to meetings appear here."
              />
            </Card>
          }
          renderItem={({ item }) => (
            <Card style={styles.card}>
              <View style={styles.topRow}>
                <View style={styles.iconBox}>
                  <FileText size={18} color={COLORS.brand} />
                </View>
                <View style={styles.metaCol}>
                  <Text style={styles.fileName} numberOfLines={1}>
                    {item.fileName}
                  </Text>
                  <Text style={styles.fileMeta}>
                    {formatFileSize(item.fileSize)} · {item.uploadedBy.name} ·{" "}
                    {formatShortDate(item.createdAt)}
                  </Text>
                </View>
              </View>

              <View style={styles.bottomRow}>
                <Pressable
                  onPress={() =>
                    router.push(`/(app)/meetings/${item.meeting.id}?tab=documents` as any)
                  }
                  style={styles.meetingChipRow}
                >
                  <CodeChip>{item.meeting.code}</CodeChip>
                  <Text style={styles.meetingTitle} numberOfLines={1}>
                    {item.meeting.title}
                  </Text>
                </Pressable>

                <View style={styles.actions}>
                  <Pressable
                    onPress={() =>
                      previewOrShareDocument(
                        item.meeting.id,
                        item.id,
                        item.fileName,
                        item.fileType
                      ).catch((e) => showToast(e.message, "error"))
                    }
                    style={styles.actionBtn}
                  >
                    <Eye size={16} color={COLORS.brand} />
                  </Pressable>
                  {canDownload ? (
                    <Pressable
                      onPress={() =>
                        shareDownloadedDocument(
                          item.meeting.id,
                          item.id,
                          item.fileName,
                          item.fileType
                        ).catch((e) => showToast(e.message, "error"))
                      }
                      style={styles.actionBtn}
                    >
                      <Download size={16} color={COLORS.inkSecondary} />
                    </Pressable>
                  ) : null}
                  {canDeleteDoc(item) ? (
                    <Pressable
                      onPress={() => handleDelete(item.id, item.fileName)}
                      style={styles.actionBtn}
                    >
                      <Trash2 size={16} color={COLORS.danger} />
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </Card>
          )}
        />
      )}
    </View>
  );
}

export default function DocumentsScreen() {
  return (
    <PermissionGate permission="documents:view" resourceName="Documents Archive">
      <DocumentsContent />
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.canvas },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  searchWrap: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    padding: SPACING.md,
  },
  searchBox: {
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
  card: { padding: SPACING.md + 2, gap: 10 },
  topRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: RADII.md,
    backgroundColor: COLORS.brandSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  metaCol: { flex: 1, minWidth: 0, gap: 2 },
  fileName: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.ink },
  fileMeta: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.inkMuted },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
  },
  meetingChipRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0 },
  meetingTitle: { flex: 1, fontFamily: FONTS.medium, fontSize: 12, color: COLORS.inkSecondary },
  actions: { flexDirection: "row", gap: 6 },
  actionBtn: {
    padding: 7,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
});
