import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

export const palette = {
  paper: '#FAFBF8',
  surface: '#FFFFFF',
  ink: '#172B2A',
  muted: '#667875',
  green: '#16856A',
  pale: '#E7F6EF',
  yellow: '#FFD976',
  border: '#E6ECE8',
  danger: '#D96555',
};

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: palette.paper,
  },
  header: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 16,
  },
  body: {
    paddingHorizontal: 20,
    paddingBottom: 36,
    gap: 16,
  },
  title: {
    color: palette.ink,
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  label: {
    color: palette.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  text: {
    color: palette.muted,
    fontSize: 15,
    lineHeight: 23,
  },
  card: {
    padding: 18,
    gap: 10,
    borderRadius: 20,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    shadowColor: '#24483B',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 14,
    paddingHorizontal: 15,
    paddingVertical: 12,
    color: palette.ink,
    backgroundColor: palette.surface,
    fontSize: 16,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  photo: {
    width: '100%',
    height: 210,
    borderRadius: 16,
    backgroundColor: palette.pale,
  },
  camera: {
    flex: 1,
  },
  button: {
    minHeight: 50,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
});

export function Button({
  title,
  onPress,
  disabled = false,
  secondary = false,
  selected = false,
  danger = false,
  style,
}) {
  const outlined = secondary && !selected;

  const backgroundColor = danger
    ? '#FFF1EE'
    : outlined
      ? palette.pale
      : palette.green;

  const textColor = danger
    ? palette.danger
    : outlined
      ? palette.green
      : palette.surface;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{
        disabled: Boolean(disabled),
        selected: Boolean(selected),
      }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor, opacity: disabled ? 0.45 : pressed ? 0.82 : 1 },
        style,
      ]}
    >
      <Text style={[styles.buttonText, { color: textColor }]}>
        {title}
      </Text>
    </Pressable>
  );
}

export function Field({ label, style, inputStyle, ...props }) {
  return (
    <View style={[{ gap: 8 }, style]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={palette.muted}
        style={[styles.input, inputStyle]}
        {...props}
      />
    </View>
  );
}

export function Badge({ text, tone = 'green' }) {
  const colors =
    tone === 'yellow'
      ? { background: '#FFF5D6', foreground: '#765C18' }
      : tone === 'danger'
        ? { background: '#FFF1EE', foreground: palette.danger }
        : { background: palette.pale, foreground: palette.green };

  return (
    <View
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: colors.background,
      }}
    >
      <Text
        style={{
          color: colors.foreground,
          fontSize: 12,
          fontWeight: '700',
        }}
      >
        {text}
      </Text>
    </View>
  );
}