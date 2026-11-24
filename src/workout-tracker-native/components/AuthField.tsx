import React, { forwardRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, type TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AUTH } from '../theme/authColors';
import { spacing, radius } from '../theme/spacing';
import { typography } from '../theme/typography';

type Props = Omit<TextInputProps, 'style' | 'secureTextEntry' | 'placeholderTextColor' | 'keyboardAppearance'> & {
  /** Shown above the field and read as its name; the placeholder is only ever an example */
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  /** Stays under the field while it's valid, so a rule like "at least 6 characters" doesn't vanish on typing */
  help?: string;
  /** Replaces the help line and outlines the field */
  error?: string | null;
  /** A password: hidden, with a show/hide toggle */
  secret?: boolean;
};

/** Label, field, and its help or error together, for the dark sign-in screens. */
const AuthField = forwardRef<TextInput, Props>(function AuthField(
  { label, icon, help, error, secret = false, ...input },
  ref,
) {
  const [shown, setShown] = useState(false);
  const note = error || help;
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.box, !!error && styles.boxError]}>
        <Ionicons name={icon} size={18} color={error ? AUTH.danger : AUTH.subtext} style={styles.icon} />
        <TextInput
          ref={ref}
          style={styles.input}
          placeholderTextColor={AUTH.placeholder}
          keyboardAppearance="dark"
          secureTextEntry={secret && !shown}
          accessibilityLabel={label}
          accessibilityHint={note || undefined}
          {...input}
        />
        {secret && (
          <TouchableOpacity
            onPress={() => setShown(s => !s)}
            style={styles.eye}
            accessibilityLabel={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          >
            <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={20} color={AUTH.subtext} />
          </TouchableOpacity>
        )}
      </View>
      {!!note && (
        <Text style={[styles.note, !!error && styles.noteError]} accessibilityLiveRegion={error ? 'polite' : 'none'}>
          {note}
        </Text>
      )}
    </View>
  );
});

export default AuthField;

const styles = StyleSheet.create({
  field: { marginBottom: spacing.md },
  label: { fontSize: typography.fontSize.sm, fontWeight: '600', color: AUTH.text, marginBottom: 6 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: AUTH.inputBg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: AUTH.border,
    paddingHorizontal: 14,
    height: 54,
  },
  boxError: { borderColor: AUTH.danger },
  icon: { marginRight: 10 },
  input: { flex: 1, color: AUTH.text, fontSize: 15 },
  eye: { padding: spacing.xs },
  note: { fontSize: 13, color: AUTH.subtext, marginTop: 6, marginLeft: 2 },
  noteError: { color: AUTH.danger },
});
