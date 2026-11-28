import React from "react";
import { Text, type StyleProp, type TextStyle } from "react-native";

function isPrimitiveTextNode(node: React.ReactNode): boolean {
  if (typeof node === "string" || typeof node === "number") {
    return true;
  }
  if (Array.isArray(node)) {
    return node.every(
      (item) =>
        item == null || typeof item === "boolean" || isPrimitiveTextNode(item)
    );
  }
  return false;
}

/**
 * Ensures strings, numbers, and mixed text/number child arrays render inside <Text>
 * rather than leaking raw text nodes into React Native <View> / <Pressable> containers.
 */
export function renderTextChildren(
  children: React.ReactNode,
  textStyle: StyleProp<TextStyle>,
  numberOfLines?: number
): React.ReactNode {
  if (isPrimitiveTextNode(children)) {
    return (
      <Text style={textStyle} numberOfLines={numberOfLines}>
        {children}
      </Text>
    );
  }

  return React.Children.map(children, (child) =>
    typeof child === "string" || typeof child === "number" ? (
      <Text style={textStyle} numberOfLines={numberOfLines}>
        {child}
      </Text>
    ) : (
      child
    )
  );
}
