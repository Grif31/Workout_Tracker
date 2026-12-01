import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  type TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamsList } from '../../navigation/types';
import { useAuth } from '../../context/AuthContext';
import SocialAuthButtons from '../../components/SocialAuthButtons';
import { useSocialAuth } from '../../hooks/useSocialAuth';
import { AUTH } from '../../theme/authColors';
import { apiFetch } from '../../utils/api';
import { openExternalLink } from '../../utils/links';
import AuthField from '../../components/AuthField';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

type Props = NativeStackScreenProps<AuthStackParamsList, 'Signup'>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Field = 'username' | 'email' | 'password' | 'confirm';
type FieldErrors = Partial<Record<Field, string>>;

// The server's validation errors read "field: message": the message goes under that field
function serverError(msg: unknown): { field?: Field; message: string } | null {
  if (typeof msg !== 'string') return null;
  const m = msg.match(/^(\w+): (.*)$/);
  if (!m) return { message: msg };
  const field = (['username', 'email', 'password'] as const).find(f => f === m[1]);
  return { field, message: m[2] };
}

// Every field at once, so a user fixes them in one pass rather than one per tap
function validate(username: string, email: string, password: string, confirm: string): FieldErrors {
  const e: FieldErrors = {};
  const name = username.trim();
  if (!name) e.username = 'Enter a username.';
  else if (name.length < 2 || name.length > 50) e.username = 'Usernames need 2 to 50 characters.';
  if (!email.trim()) e.email = 'Enter your email address.';
  else if (!EMAIL_RE.test(email.trim())) e.email = 'Enter a valid email address, like name@example.com.';
  if (!password) e.password = 'Enter a password.';
  else if (password.length < 6) e.password = 'Password must be at least 6 characters.';
  if (!confirm) e.confirm = 'Enter your password again.';
  else if (password && confirm !== password) e.confirm = 'Passwords do not match.';
  return e;
}

export default function SignupScreen({ navigation }: Props) {
  const { login } = useAuth();
  const { handleApple, handleGoogle, googleAvailable } = useSocialAuth();

  const [username, setUsername]           = useState('');
  const [email, setEmail]                 = useState('');
  const [password, setPassword]           = useState('');
  const [confirmPassword, setConfirm]     = useState('');
  const [errors, setErrors]               = useState<FieldErrors>({});
  // Only for failures that belong to no one field (the network, an unexpected server reply)
  const [error, setError]                 = useState('');
  const [loading, setLoading]             = useState(false);
  const emailRef    = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmRef  = useRef<TextInput>(null);

  // Editing a field clears its own error, not the others', except that a password
  // mismatch is about both fields
  const edit = (field: Field, set: (v: string) => void) => (v: string) => {
    set(v);
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: undefined }));
    if (field === 'password' && confirmPassword && errors.confirm) setErrors(prev => ({ ...prev, confirm: undefined }));
  };

  const handleSignup = async () => {
    setError('');
    const found = validate(username, email, password, confirmPassword);
    setErrors(found);
    if (Object.keys(found).length) return;
    setLoading(true);
    try {
      const res = await apiFetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), email: email.trim(), password }),
      });
      const data = await res.json();
      if (res.ok) {
        await login(data.user ?? data, data.token ?? data.access_token, data.refresh_token);
      } else {
        const err = serverError(data.message);
        if (err?.field) setErrors({ [err.field]: err.message });
        else setError(err?.message || 'Could not create account.');
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={AUTH.bg} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Back */}
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} accessibilityLabel="Go back">
            <Ionicons name="arrow-back" size={24} color={AUTH.text} />
          </TouchableOpacity>

          {/* Header */}
          <Text style={styles.title}>Create Account</Text>

          <AuthField
            label="Username"
            icon="at-outline"
            help="2 to 50 characters"
            error={errors.username}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username-new"
            textContentType="username"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => emailRef.current?.focus()}
            value={username}
            onChangeText={edit('username', setUsername)}
          />

          <AuthField
            ref={emailRef}
            label="Email"
            icon="mail-outline"
            placeholder="name@example.com"
            error={errors.email}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordRef.current?.focus()}
            value={email}
            onChangeText={edit('email', setEmail)}
          />

          <AuthField
            ref={passwordRef}
            label="Password"
            icon="lock-closed-outline"
            secret
            help="At least 6 characters"
            error={errors.password}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => confirmRef.current?.focus()}
            value={password}
            onChangeText={edit('password', setPassword)}
          />

          <AuthField
            ref={confirmRef}
            label="Confirm password"
            icon="lock-closed-outline"
            secret
            error={errors.confirm}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={handleSignup}
            value={confirmPassword}
            onChangeText={edit('confirm', setConfirm)}
          />

          {!!error && <Text style={styles.errorText} accessibilityLiveRegion="polite">{error}</Text>}

          {/* Create account button */}
          <TouchableOpacity
            style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
            onPress={handleSignup}
            disabled={loading}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>{loading ? 'Creating account…' : 'Create Account'}</Text>
          </TouchableOpacity>

          {/* Social */}
          <SocialAuthButtons
            onApple={handleApple}
            onGoogle={handleGoogle}
            google={googleAvailable}
            label="or sign up with"
          />

          {/* Disclaimer */}
          <Text style={styles.disclaimer}>
            By creating an account, you agree to our{' '}
            <Text style={styles.disclaimerLink} onPress={() => openExternalLink('https://aretefitnessapp.com/terms')}>
              Terms of Service
            </Text>
            {' '}and{' '}
            <Text style={styles.disclaimerLink} onPress={() => openExternalLink('https://aretefitnessapp.com/privacy')}>
              Privacy Policy
            </Text>
          </Text>

          {/* Log in link */}
          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Already have an account?</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={styles.footerLink}> Log In</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: AUTH.bg },
  scroll:    { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: 40 },

  backBtn: { marginBottom: 28, alignSelf: 'flex-start', padding: spacing.xs },

  title:    { fontSize: 30, fontWeight: '700', color: AUTH.text, marginBottom: spacing.lg },

  errorText: {
    color: AUTH.danger,
    fontSize: typography.fontSize.sm,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },

  primaryBtn: {
    backgroundColor: AUTH.accent,
    borderRadius: 14,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  primaryBtnDisabled: { opacity: 0.6 },
  primaryBtnText: { fontSize: typography.fontSize.md, fontWeight: '700', color: '#000' },

  disclaimer: {
    fontSize: 12,
    color: AUTH.subtext,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: spacing.sm,
  },
  disclaimerLink: {
    color: AUTH.accent,
    textDecorationLine: 'underline',
  },

  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 20 },
  footerText: { fontSize: typography.fontSize.sm, color: AUTH.subtext },
  footerLink: { fontSize: typography.fontSize.sm, color: AUTH.accent, fontWeight: '600' },
});
