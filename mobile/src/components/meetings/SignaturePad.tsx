import React, { useImperativeHandle, useRef, useState } from "react";
import {
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { captureRef } from "react-native-view-shot";
import { PenTool, RotateCcw, Type } from "lucide-react-native";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import { Input } from "../ui/FormInput";

export interface SignaturePadHandle {
  isValid: () => boolean;
  captureDataUrl: () => Promise<string>;
  clear: () => void;
}

export const SignaturePad = React.forwardRef<
  SignaturePadHandle,
  {
    defaultName?: string;
    onChangeValid?: (valid: boolean) => void;
    footerCaption?: string;
  }
>(function SignaturePad(
  {
    defaultName = "",
    onChangeValid,
    footerCaption = "Digitally signed · Ahununu Portal",
  },
  ref
) {
  const [tab, setTab] = useState<"draw" | "type">("draw");
  const [paths, setPaths] = useState<string[]>([]);
  const [currentPath, setCurrentPath] = useState<string>("");
  const [typedName, setTypedName] = useState(defaultName);
  const [typedStyle, setTypedStyle] = useState<"elegant" | "classic" | "modern">(
    "elegant"
  );

  const drawShotRef = useRef<any>(null);
  const typeShotRef = useRef<any>(null);
  const activeStrokeRef = useRef<string>("");

  const hasDrawn = paths.length > 0 || currentPath.length > 0;
  const isTypedValid = typedName.trim().length > 0;

  React.useEffect(() => {
    onChangeValid?.(tab === "draw" ? hasDrawn : isTypedValid);
  }, [tab, hasDrawn, isTypedValid, onChangeValid]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const start = `M${locationX.toFixed(1)},${locationY.toFixed(1)}`;
        activeStrokeRef.current = start;
        setCurrentPath(start);
      },
      onPanResponderMove: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const next = `${activeStrokeRef.current} L${locationX.toFixed(1)},${locationY.toFixed(1)}`;
        activeStrokeRef.current = next;
        setCurrentPath(next);
      },
      onPanResponderRelease: () => {
        if (activeStrokeRef.current) {
          const finished = activeStrokeRef.current;
          setPaths((prev) => [...prev, finished]);
          activeStrokeRef.current = "";
          setCurrentPath("");
        }
      },
      onPanResponderTerminate: () => {
        if (activeStrokeRef.current) {
          const finished = activeStrokeRef.current;
          setPaths((prev) => [...prev, finished]);
          activeStrokeRef.current = "";
          setCurrentPath("");
        }
      },
    })
  ).current;

  useImperativeHandle(ref, () => ({
    isValid: () => (tab === "draw" ? hasDrawn : isTypedValid),
    clear: () => {
      activeStrokeRef.current = "";
      setCurrentPath("");
      setPaths([]);
    },
    captureDataUrl: async () => {
      const targetRef = tab === "draw" ? drawShotRef.current : typeShotRef.current;
      if (!targetRef) {
        throw new Error("Signature canvas is not ready.");
      }
      const base64 = await captureRef(targetRef, {
        format: "png",
        quality: 0.95,
        result: "data-uri",
      });
      return base64;
    },
  }));

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.label}>
          Digital Signature <Text style={styles.req}>*</Text>
        </Text>
        <View style={styles.modeSwitch}>
          <Pressable
            onPress={() => setTab("draw")}
            style={[styles.modeBtn, tab === "draw" && styles.modeBtnActive]}
          >
            <PenTool
              size={13}
              color={tab === "draw" ? COLORS.brand : COLORS.inkMuted}
            />
            <Text
              style={[
                styles.modeText,
                tab === "draw" && styles.modeTextActive,
              ]}
            >
              Draw
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setTab("type")}
            style={[styles.modeBtn, tab === "type" && styles.modeBtnActive]}
          >
            <Type
              size={13}
              color={tab === "type" ? COLORS.brand : COLORS.inkMuted}
            />
            <Text
              style={[
                styles.modeText,
                tab === "type" && styles.modeTextActive,
              ]}
            >
              Type
            </Text>
          </Pressable>
        </View>
      </View>

      {tab === "draw" ? (
        <View style={styles.drawWrap}>
          <View
            ref={drawShotRef}
            collapsable={false}
            style={styles.canvasBox}
            {...panResponder.panHandlers}
          >
            <Svg style={StyleSheet.absoluteFill}>
              {paths.map((d, idx) => (
                <Path
                  key={idx}
                  d={d}
                  stroke={COLORS.brand}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ))}
              {currentPath ? (
                <Path
                  d={currentPath}
                  stroke={COLORS.brand}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ) : null}
            </Svg>
            {!hasDrawn ? (
              <View pointerEvents="none" style={styles.placeholderOverlay}>
                <PenTool size={20} color={COLORS.inkSubtle} />
                <Text style={styles.placeholderTitle}>
                  Draw your signature here
                </Text>
                <Text style={styles.placeholderSub}>Use your finger or stylus</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.drawFooter}>
            <Text style={styles.hintText}>Sign inside the dashed box above</Text>
            <Pressable
              onPress={() => {
                activeStrokeRef.current = "";
                setCurrentPath("");
                setPaths([]);
              }}
              disabled={!hasDrawn}
              style={[styles.clearBtn, !hasDrawn && { opacity: 0.4 }]}
            >
              <RotateCcw size={13} color={COLORS.danger} />
              <Text style={styles.clearText}>Clear</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.typeWrap}>
          <Input
            value={typedName}
            onChangeText={setTypedName}
            placeholder="Full Legal Name"
          />

          <View style={styles.styleRow}>
            {(["elegant", "classic", "modern"] as const).map((style) => {
              const selected = typedStyle === style;
              return (
                <Pressable
                  key={style}
                  onPress={() => setTypedStyle(style)}
                  style={[
                    styles.styleChip,
                    selected && styles.styleChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.styleChipText,
                      selected && styles.styleChipTextActive,
                    ]}
                  >
                    {style}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View ref={typeShotRef} collapsable={false} style={styles.typedPreview}>
            <Text
              style={[
                styles.typedNameText,
                typedStyle === "elegant" && { fontStyle: "italic", fontSize: 28 },
                typedStyle === "classic" && {
                  fontStyle: "italic",
                  fontFamily: FONTS.bold,
                  fontSize: 26,
                },
                typedStyle === "modern" && {
                  fontFamily: FONTS.bold,
                  fontSize: 24,
                  letterSpacing: 0.5,
                },
              ]}
            >
              {typedName.trim() || defaultName || "Your Name"}
            </Text>
            <View style={styles.sigLine} />
            <Text style={styles.sigMeta}>{footerCaption}</Text>
          </View>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: { gap: 10 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  label: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.inkSecondary,
  },
  req: { color: COLORS.danger },
  modeSwitch: {
    flexDirection: "row",
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.md,
    padding: 3,
    gap: 3,
  },
  modeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.sm,
  },
  modeBtnActive: {
    backgroundColor: COLORS.surface,
  },
  modeText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  modeTextActive: {
    color: COLORS.brand,
    fontFamily: FONTS.bold,
  },
  drawWrap: { gap: 6 },
  canvasBox: {
    height: 150,
    borderRadius: RADII.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    overflow: "hidden",
  },
  placeholderOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  placeholderTitle: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.inkSubtle,
  },
  placeholderSub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: COLORS.inkSubtle,
  },
  drawFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  hintText: { fontFamily: FONTS.regular, fontSize: 11.5, color: COLORS.inkMuted },
  clearBtn: { flexDirection: "row", alignItems: "center", gap: 4, padding: 4 },
  clearText: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.danger },
  typeWrap: { gap: 10 },
  styleRow: { flexDirection: "row", gap: 8 },
  styleChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: "center",
  },
  styleChipActive: {
    borderColor: COLORS.brand,
    backgroundColor: COLORS.brandSoft,
  },
  styleChipText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.inkBody,
    textTransform: "capitalize",
  },
  styleChipTextActive: {
    color: COLORS.brand,
    fontFamily: FONTS.bold,
  },
  typedPreview: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.lg,
    paddingVertical: 18,
    paddingHorizontal: SPACING.lg,
    alignItems: "center",
    gap: 6,
  },
  typedNameText: {
    color: COLORS.brand,
    fontFamily: FONTS.medium,
  },
  sigLine: {
    width: "75%",
    height: 1.5,
    backgroundColor: COLORS.accent,
    marginTop: 4,
  },
  sigMeta: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: COLORS.inkMuted,
  },
});
